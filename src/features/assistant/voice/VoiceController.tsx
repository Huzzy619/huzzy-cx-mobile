import { useEffect, useRef, useState } from 'react';
import { AndroidAudioTypePresets, AudioSession } from '@livekit/react-native';
import { Room, RoomEvent, Track, type RemoteTrackPublication } from 'livekit-client';

import { ApiError } from '@/api';
import { authSession } from '@/lib/auth';
import { noteDiagnostic } from '@/lib/diagnostics';
import { useCallBusy } from '@/stores/callBusy';

import { useAskStore } from '../askStore';
import { track } from '../track';
import { useComposedContext } from '../pageContext';
import { loadPlans, usePlanStore, type Plan } from '../plan';
import { useAskChat } from '../useAskChat';

import { FAREWELL_LIMIT_MS, untilFarewellSpoken } from './farewell';
import { isBackground, watchBackground, watchCallConflict } from './background';
import { NoticeBook } from './notices';
import { planReadout } from './planReadout';
import { SentenceSplitter } from './sentenceSplitter';
import { fetchGreeting, useVoicePrefs } from './prefs';
import { endVoiceSession, forgetAssistantSession, startAssistantSession } from './session';
import { spokenDecision } from './spokenDecision';
import { notificationIndicator } from './systemIndicator';
import { keepSignedIn } from './tokenKeepalive';
import { speechText } from './speechText';
import { TurnGate } from './turnGate';
import { VoiceOnboarding } from './VoiceOnboarding';
import { useVoiceStore } from './voiceStore';

const TURN_TOPIC = 'kora.voice.turn';
const SAY_TOPIC = 'kora.voice.say';
const CAPTION_TOPIC = 'lk.transcription';
const STOP_METHOD = 'kora.voice.stop';
const THINKING_METHOD = 'kora.voice.thinking';
const MUTE_METHOD = 'kora.voice.mute';
const BACKGROUND_METHOD = 'kora.voice.background';
/** A lookup that takes longer than this earns a spoken "Let me check." Before
 * that, a quiet typing sound fills the wait. */
const FILLER_AFTER_MS = 4000;
const PLAN_CHANGED = 'That plan changed. Have a look at it on your screen.';
const APPROVING = 'Okay, going ahead.';
const STOPPING = "Okay, I won't do it.";
const CALL_NOTE = "Voice mode can't run during a call.";

function startFailureText(error: unknown): string {
  const status = error instanceof ApiError ? error.status : undefined;
  if (status === 429) return error instanceof ApiError ? error.message : 'Voice is busy. Try again later.';
  if (status === 404) return "Voice isn't turned on for your organisation.";
  return "Voice isn't available right now. You can still type.";
}

/** Mounted once, above the tabs, so voice survives moving between screens. */
export function VoiceController() {
  const requested = useVoiceStore((s) => s.requested);
  return requested ? <VoiceGate /> : null;
}

/** The first time, the welcome comes before anything connects (AK22). */
function VoiceGate() {
  const loaded = useVoicePrefs((s) => s.loaded);
  const welcomeSeen = useVoicePrefs((s) => s.welcomeSeen);
  const [done, setDone] = useState(false);

  useEffect(() => {
    // Not knowing yet must not block voice: treat a failure as "seen".
    if (!loaded) {
      void useVoicePrefs
        .getState()
        .load()
        .catch(() => useVoicePrefs.setState({ loaded: true, welcomeSeen: true }));
    }
  }, [loaded]);

  if (!loaded) return null;
  if (!welcomeSeen && !done) return <VoiceOnboarding onDone={() => setDone(true)} />;
  return <VoiceSession />;
}

/**
 * Ask Kora voice mode (AK16): LiveKit only listens and speaks. What the user says goes into the same chat
 * and thread as typing, so tools, cards, plans and permissions are unchanged (ASK-VOICE-01). Kora's
 * answer is spoken a sentence at a time, or all at once when it used lookups, because the figure check
 * can still rewrite an answer after it streams (ASK-VOICE-31).
 */
function VoiceSession() {
  'use no memo';
  const chat = useAskChat(useComposedContext());
  const chatRef = useRef(chat);
  useEffect(() => {
    chatRef.current = chat;
  });

  useEffect(() => {
    const store = useVoiceStore;
    // A call and voice mode can't share the microphone (ASK-VOICE-90).
    if (useCallBusy.getState().busy) {
      store.getState().set({ requested: false, error: CALL_NOTE });
      return;
    }
    let live = true;
    const room = new Room({
      adaptiveStream: false,
      dynacast: false,
      audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    let roomName = '';
    let agentIdentity = '';
    let outbox: Promise<void> = Promise.resolve();
    let barge = false;
    // Kora was asked to end the conversation: the run after that is its goodbye.
    let farewell = false;
    let sawLookup = false;
    let spoke = false;
    let filler: ReturnType<typeof setTimeout> | undefined;
    let splitter = new SentenceSplitter();
    let waitingBefore = new Set<string>();
    // The plan read aloud, waiting for the user's answer (ASK-VOICE-40).
    let pending: Plan | null = null;
    // AK20: what to say when a plan settles, and what to release on the way out.
    const notices = new NoticeBook();
    const releases: (() => void)[] = [];

    const speak = (text: string) => {
      const words = speechText(text);
      if (!words || barge) return;
      spoke = true;
      // One stream per piece, in order: the worker speaks them as they come.
      outbox = outbox
        .then(async () => {
          const writer = await room.localParticipant.streamText({ topic: SAY_TOPIC });
          await writer.write(words);
          await writer.close();
        })
        .catch(() => undefined);
    };

    const rpc = async (method: string, payload = '') => {
      if (!agentIdentity) return;
      try {
        await room.localParticipant.performRpc({ destinationIdentity: agentIdentity, method, payload });
      } catch {
        // The worker may already have stopped; nothing to undo.
      }
    };

    const stopSpeaking = () => {
      outbox = Promise.resolve();
      void rpc(STOP_METHOD);
    };

    /** The user answered the plan Kora read out: a clear yes, no, or something else. */
    const answerPlan = async (text: string) => {
      const plan = pending;
      if (!plan) return;
      const decide = (decision: 'approve' | 'reject') =>
        chatRef.current.resume({ decision, plan_id: plan.id, revision: plan.revision });
      try {
        const result = await spokenDecision(plan.id, text, plan.revision);
        if (result.decision === 'approve' && result.spoken_allowed) {
          pending = null;
          speak(APPROVING);
          track('assistant_plan_approved', { via: 'voice' });
          decide('approve');
        } else if (result.decision === 'approve') {
          // Needs a tap: say why, and keep waiting for it.
          speak(result.reason);
        } else if (result.decision === 'reject') {
          pending = null;
          speak(STOPPING);
          track('assistant_plan_rejected', { via: 'voice' });
          decide('reject');
        } else {
          // Anything else is a normal message, which sets the plan aside.
          pending = null;
          chatRef.current.send(text);
        }
      } catch (error) {
        pending = null;
        if (error instanceof ApiError && error.status === 409) speak(PLAN_CHANGED);
        else chatRef.current.send(text);
      }
    };

    const gate = new TurnGate(
      (turn) => {
        barge = false;
        if (pending) {
          void answerPlan(turn.text);
          return;
        }
        const sendIt = (tries: number) => {
          // The stopped run needs a moment to release the thread.
          if (!live || chatRef.current.send(turn.text) || tries <= 0) return;
          setTimeout(() => sendIt(tries - 1), 150);
        };
        sendIt(10);
      },
      () => {
        stopSpeaking();
        void chatRef.current.stop();
      },
      () => chatRef.current.agent.isRunning,
    );

    const unsubscribe = chatRef.current.agent.subscribe({
      onRunStartedEvent: () => {
        pending = null;
        barge = false;
        farewell = store.getState().endAfterSpeech;
        sawLookup = false;
        spoke = false;
        splitter = new SentenceSplitter();
        // Plans already waiting before this run; only a new one is announced.
        waitingBefore = new Set(
          Object.values(usePlanStore.getState().plans)
            .filter((plan) => plan.status === 'awaiting_user')
            .map((plan) => plan.id),
        );
        store.getState().set({ running: true });
      },
      onToolCallStartEvent: () => {
        if (!sawLookup) void rpc(THINKING_METHOD, 'on');
        sawLookup = true;
        if (!spoke && !filler) filler = setTimeout(() => speak('Let me check.'), FILLER_AFTER_MS);
      },
      onTextMessageContentEvent: ({ event }) => {
        if (sawLookup || barge) return;
        splitter.push(event.delta).forEach(speak);
      },
      onRunFinalized: async () => {
        void rpc(THINKING_METHOD, 'off');
        clearTimeout(filler);
        filler = undefined;
        const last = [...chatRef.current.agent.messages].reverse().find((m) => m.role === 'assistant');
        if (sawLookup && last && typeof last.content === 'string') speak(last.content);
        else splitter.flush().forEach(speak);
        store.getState().set({ running: false });
        gate.runEnded();
        notices.drain().forEach(speak);
        if (farewell) {
          // The goodbye is queued: close once it has been spoken.
          void outbox.then(() => untilFarewellSpoken(() => store.getState().agentSpeaking)).then(() => close(null));
          return;
        }
        try {
          const plans = await loadPlans(useAskStore.getState().threadId);
          const fresh = plans.find((plan) => plan.status === 'awaiting_user' && !waitingBefore.has(plan.id));
          if (fresh) {
            pending = fresh;
            speak(planReadout(fresh));
          }
        } catch {
          // The plan card is on screen either way.
        }
      },
    }).unsubscribe;

    /** Release everything. Safe to call twice. */
    const teardown = () => {
      if (!live) return;
      live = false;
      unsubscribe();
      clearTimeout(filler);
      releases.splice(0).forEach((release) => release());
      void notificationIndicator.hide();
      void room.disconnect();
      if (roomName) {
        forgetAssistantSession();
        void endVoiceSession(roomName).catch(() => undefined);
      }
      void AudioSession.stopAudioSession();
    };
    const close = (error: string | null) => {
      if (!live) return;
      teardown();
      store.getState().set({ requested: false, connected: false, agentTrack: null, error });
    };

    room
      .on(RoomEvent.TrackSubscribed, (remote, publication: RemoteTrackPublication, participant) => {
        if (remote.kind !== Track.Kind.Audio) return;
        agentIdentity = participant.identity;
        if (isBackground()) void rpc(BACKGROUND_METHOD, 'on');
        store.getState().set({ agentTrack: { participant, publication, source: Track.Source.Microphone } });
      })
      .on(RoomEvent.ParticipantConnected, (participant) => {
        if (!agentIdentity) agentIdentity = participant.identity;
      })
      .on(RoomEvent.ActiveSpeakersChanged, (active) => {
        const agentTalking = active.some((speaker) => !speaker.isLocal);
        const userTalking = active.some((speaker) => speaker.isLocal);
        store.getState().set({ agentSpeaking: agentTalking });
        // The user talked over Kora: stop the voice now and drop what is left of this answer. The run
        // itself stops when the new turn arrives.
        // Only Kora's own voice can be talked over. A sound while it is still looking something up must
        // not silence the answer that follows.
        if (userTalking && agentTalking) {
          barge = true;
          stopSpeaking();
        }
      })
      .on(RoomEvent.Disconnected, () => close(null));

    room.registerTextStreamHandler(TURN_TOPIC, async (reader) => {
      try {
        const { turn_id: turnId, text } = JSON.parse(await reader.readAll()) as { turn_id: string; text: string };
        if (text?.trim()) gate.arrive({ turnId, text: text.trim() });
      } catch {
        // A garbled turn is lost, not fatal: the user says it again.
      }
    });
    room.registerTextStreamHandler(CAPTION_TOPIC, async (reader, sender) => {
      try {
        const text = (await reader.readAll()).trim();
        if (!text) return;
        const own = sender.identity === room.localParticipant.identity;
        store.getState().set(own ? { userCaption: text } : { koraCaption: text });
      } catch {
        // Captions are a convenience.
      }
    });

    // The mute button sits in the panel; it asks through the store.
    const unmuteWatcher = store.subscribe((state, previous) => {
      if (state.muted === previous.muted || !live) return;
      void room.localParticipant.setMicrophoneEnabled(!state.muted);
      void rpc(MUTE_METHOD, state.muted ? 'on' : 'off');
    });
    // If Kora is asked to end the conversation but no goodbye follows, close anyway.
    let endTimer: ReturnType<typeof setTimeout> | undefined;
    const endWatcher = store.subscribe((state, previous) => {
      if (!state.endAfterSpeech || previous.endAfterSpeech || !live) return;
      endTimer = setTimeout(() => close(null), FAREWELL_LIMIT_MS);
    });
    releases.push(endWatcher, () => clearTimeout(endTimer));
    // A call that starts ends voice mode, and it does not start again by itself (ASK-VOICE-90).
    const callWatcher = watchCallConflict(() => close(CALL_NOTE));

    // AK20: keep going in the background, stay signed in, say when a plan settles.
    releases.push(
      watchBackground((background) => {
        void rpc(BACKGROUND_METHOD, background ? 'on' : 'off');
        if (background) void notificationIndicator.show({ muted: store.getState().muted });
        else void notificationIndicator.hide();
      }),
      // The notification's Mute changes its own label, so it is shown again.
      store.subscribe((state, previous) => {
        if (state.muted !== previous.muted && isBackground()) void notificationIndicator.show({ muted: state.muted });
      }),
      notificationIndicator.onAction((action) => {
        if (action === 'end') close(null);
        else store.getState().set({ muted: !store.getState().muted });
      }),
      keepSignedIn({
        getToken: () => authSession.accessToken,
        refresh: () => authSession.refresh(),
        onTokenChange: (listener) => authSession.onAccessTokenChange(listener),
        onSignedOut: () => close(null),
      }),
      usePlanStore.subscribe((state, previous) => {
        for (const plan of Object.values(state.plans)) {
          const text = notices.settle(
            previous.plans[plan.id],
            plan,
            chatRef.current.agent.isRunning || pending !== null,
          );
          if (text) speak(text);
        }
      }),
    );

    // Kora speaks first: an introduction in a new thread, or a line that shows it knows what was said before
    // in an old one (AK22).
    const greet = async () => {
      try {
        const { text } = await fetchGreeting(useAskStore.getState().threadId);
        // The worker joins a moment after we do; a line sent early is lost.
        for (let waited = 0; live && !agentIdentity && waited < 10_000; waited += 250) {
          await new Promise((resolve) => setTimeout(resolve, 250));
        }
        await new Promise((resolve) => setTimeout(resolve, 600));
        if (live && agentIdentity) speak(text);
      } catch {
        // Silence is fine: the user can simply start talking.
      }
    };

    (async () => {
      try {
        // Speaker by default, headset and Bluetooth when present (ASK-VOICE-UX-24).
        await AudioSession.configureAudio({
          android: {
            preferredOutputList: ['bluetooth', 'headset', 'speaker'],
            audioTypeOptions: AndroidAudioTypePresets.communication,
          },
          ios: { defaultOutput: 'speaker' },
        });
        await AudioSession.startAudioSession();
        const session = await startAssistantSession(useAskStore.getState().threadId);
        if (!live) return;
        roomName = session.room;
        await room.connect(session.url, session.token);
        await room.localParticipant.setMicrophoneEnabled(true);
        if (!live) return;
        store.getState().set({ connected: true });
        void greet();
      } catch (error) {
        noteDiagnostic('ask-kora voice start failed');
        close(startFailureText(error));
      }
    })();

    return () => {
      unmuteWatcher();
      callWatcher();
      // Only release: the effect may run again, which must not end the user's voice mode.
      teardown();
    };
  }, []);

  return null;
}
