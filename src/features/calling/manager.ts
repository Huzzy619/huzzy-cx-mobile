import * as Crypto from 'expo-crypto';
import { router, type Href } from 'expo-router';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { ApiError } from '@/api';
import { agentAudienceCopy } from '@/core/interventions';
import { announce } from '@/lib/a11y';
import { ensureBackgroundSession } from '@/lib/auth';
import { Sentry } from '@/lib/telemetry/sentry';

import {
  ackRing,
  acceptVoice,
  activeCalls,
  changeInterventionMode,
  declineRing,
  endCall,
  rejoinCall,
  setHold,
  startIntervention,
  stopIntervention,
  syncIntervention,
} from './api';
import {
  callReducer,
  dtmfCode,
  initialCall,
  isBusy,
  isLive,
  micOpen,
  remoteAudible,
  speaks,
  type CallEvent,
  type CallInfo,
  type CallState,
  type DtmfKey,
  type EndReason,
  type InterventionMode,
} from './machine';
import { CallMedia, type MediaHandlers } from './media';
import { parseRing, type IncomingRing } from './ring-payload';
import { systemCall, type SystemCall, type SystemEndReason } from './system-call';
import { addTranscriptLine, clearTranscript } from './transcript';

/**
 * The call manager: the one place that turns taps, pushes, CallKit / ConnectionService events
 * and LiveKit events into machine events, and machine states into audio and system-UI changes.
 *
 * Three ways in:
 * - Accept on the Desk card → `acceptVoiceOffer` → connecting straight away (M07).
 * - A ring from a push → `receiveRing` → ringing → `answerRing` / `declineRing` (M08).
 * - A supervisor joins a live call → `joinAsSupervisor` → Monitor, Whisper, Barge or Take over (M09).
 */

type Quality = 'excellent' | 'good' | 'poor' | 'lost' | 'unknown';

type CallStore = CallState & { quality: Quality; busy: boolean };

/** Module-level, so the call outlives screens and the app-lock screen (which unmounts the stack). */
export const useCall = create<CallStore>(() => ({ ...initialCall, quality: 'unknown', busy: false }));

type Deps = { media: CallMedia; system: SystemCall; now: () => number };
let deps: Deps = { media: new CallMedia(), system: systemCall, now: () => Date.now() };

/** Tests swap the native pieces for fakes. */
export function setCallDeps(next: Partial<Deps>) {
  deps = { ...deps, ...next };
}

function state(): CallState {
  return useCall.getState();
}

function dispatch(event: CallEvent) {
  const before = state();
  const after = callReducer(before, event);
  if (after === before) return;
  useCall.setState(after);
  // Audio follows the state: mic only while active, unmuted and not held; customer silent on hold.
  if (isLive(after)) {
    void deps.media.setMic(micOpen(after)).catch(() => undefined);
    deps.media.setRemoteAudible(remoteAudible(after));
  }
  if (needsTicker(after)) startTicker();
  if (after.phase === 'ended' && before.phase !== 'ended') void finish(after.endReason ?? 'remote');
}

// --- Clock: ends a ring at its expiry and a reconnect after 20 s ---------------------

let ticker: ReturnType<typeof setInterval> | null = null;

function needsTicker(s: CallState) {
  return s.phase === 'ringing' || s.phase === 'reconnecting';
}

function startTicker() {
  if (ticker) return;
  ticker = setInterval(() => {
    dispatch({ type: 'TICK', at: deps.now() });
    if (!needsTicker(state()) && ticker) {
      clearInterval(ticker);
      ticker = null;
    }
  }, 1000);
}

// --- System call UI ------------------------------------------------------------------

let setupDone = false;
async function ensureSetup() {
  if (setupDone) return;
  await deps.system.setup({
    onEnd: () => void (state().phase === 'ringing' ? rejectRing() : hangUp()),
    onAnswer: () => void answerRing(),
    onIncomingShown: (uuid, payload) => {
      const ring = parseRing(payload);
      if (ring) receiveRing(ring, { shownBySystem: true });
      else deps.system.end(uuid, 'missed');
    },
    onMute: (_uuid, muted) => dispatch({ type: 'MUTE', muted }),
    // The OS holds our call for a cellular call; the agent's own hold goes through toggleHold.
    onHold: (_uuid, held) => dispatch({ type: 'INTERRUPTED', interrupted: held }),
    onDtmf: (_uuid, digits) => {
      for (const digit of digits) if (/[0-9*#]/.test(digit)) void sendDigit(digit as DtmfKey);
    },
    onAudioRoute: (route) => dispatch({ type: 'SPEAKER', speaker: /speaker/i.test(route) }),
  });
  setupDone = true;
}

/**
 * At launch. iOS listens to CallKit straight away, because a VoIP push may already be ringing.
 * Android sets up its call service on the first call instead.
 */
export function installCalls() {
  if (Platform.OS === 'ios') void ensureSetup().catch(() => undefined);
}

// --- Connecting ----------------------------------------------------------------------

type Joined = { token: string; media_url: string; on_hold?: boolean };

function mediaHandlers(incoming: boolean, span?: ReturnType<typeof Sentry.startInactiveSpan>): MediaHandlers {
  return {
    onConnected: () => {
      if (!isLive(state())) return; // hung up while connecting
      const { uuid } = state();
      if (uuid) deps.system.connected(uuid, incoming);
      dispatch({ type: 'MEDIA_CONNECTED', at: deps.now() });
      span?.end();
    },
    onReconnecting: () => dispatch({ type: 'NETWORK_LOST', at: deps.now() }),
    onReconnected: () => dispatch({ type: 'NETWORK_REGAINED' }),
    onDisconnected: (meaning) => {
      if (!isLive(state())) return;
      const reason: EndReason = meaning === 'replaced' ? 'answered_elsewhere' : meaning === 'local' ? 'local' : meaning;
      dispatch({ type: 'END', reason, at: deps.now() });
    },
    onQuality: (quality) => useCall.setState({ quality }),
    onTranscript: addTranscriptLine,
  };
}

type JoinOptions = { route: Href; publishMic: boolean };

/** Join the call: accept (or rejoin) on the server, then LiveKit. Shared by every way in. */
async function join(
  call: CallInfo,
  getToken: () => Promise<Joined>,
  incoming: boolean,
  { route, publishMic }: JoinOptions = { route: `/call/${call.interactionId}`, publishMic: true },
) {
  const { uuid } = state();
  if (!uuid) return false;
  // The call can end during any await below; nothing more may be opened for it then.
  const over = () => state().uuid !== uuid || !isLive(state());
  const span = Sentry.startInactiveSpan({ name: 'call.accept_to_audio', op: 'call.connect' });
  clearTranscript();
  router.push(route);
  try {
    await ensureSetup();
    if (over()) return abandon(span);
    if (incoming) deps.system.answered(uuid, call.label || 'Kora call');
    else deps.system.start(uuid, call.label || 'Kora call');
    // Accept while the system UI animates (MOB-CALL-13), then connect with that one token.
    const joined = await getToken();
    if (over()) return abandon(span);
    await deps.media.configureAudio();
    if (over()) return abandon(span);
    await deps.media.connect(joined.media_url, joined.token, mediaHandlers(incoming, span), { publishMic });
    if (over()) return abandon(span);
    if (joined.on_hold) dispatch({ type: 'HOLD', onHold: true });
    return true;
  } catch (error) {
    if (over()) return abandon(span);
    span.end();
    const message = error instanceof ApiError && error.status < 500 ? error.message : 'The call could not connect.';
    dispatch({ type: 'END', reason: 'failed', at: deps.now(), error: message });
    return false;
  }
}

/** The call ended while it was still connecting: close whatever was opened after that. */
async function abandon(span: ReturnType<typeof Sentry.startInactiveSpan>) {
  span.end();
  // A newer call owns the media now, so leave it alone.
  if (!isLive(state())) {
    await deps.media.disconnect().catch(() => undefined);
    await deps.media.stopAudio().catch(() => undefined);
  }
  return false;
}

/** Start a call that didn't ring (Desk accept, rejoin). */
function startOutgoing(call: CallInfo, getToken: () => Promise<Joined>) {
  const uuid = Crypto.randomUUID();
  dispatch({ type: 'START', call, uuid });
  if (state().uuid !== uuid) return Promise.resolve(false); // another call is live
  return join(call, getToken, false);
}

async function acceptToken(assignmentId: string): Promise<Joined> {
  const accepted = await acceptVoice(assignmentId, { assignmentId });
  if (!accepted.token || !accepted.media_url) throw new Error('This escalation has no live call.');
  return { token: accepted.token, media_url: accepted.media_url };
}

/** Accept from the Desk card (calling.md §2.2). If that offer is ringing, this answers the ring. */
export function acceptVoiceOffer(offer: { id: string; interaction_id: string; label: string; queueName?: string }) {
  const current = state();
  if (current.phase === 'ringing' && current.call?.assignmentId === offer.id) return answerRing();
  const call: CallInfo = {
    interactionId: offer.interaction_id,
    assignmentId: offer.id,
    label: offer.label,
    queueName: offer.queueName ?? '',
  };
  return startOutgoing(call, () => acceptToken(offer.id));
}

// --- Ringing (M08) -------------------------------------------------------------------

/**
 * A ring arrived by push. `shownBySystem` = iOS, where CallKit already rings; Android shows
 * Kora's incoming-call notification here. A late or duplicate ring ends at once (MOB-CALL-10).
 */
export function receiveRing(ring: IncomingRing, { shownBySystem }: { shownBySystem: boolean }) {
  const current = state();
  if (current.ring?.ringId === ring.ringId) return; // the same ring, delivered twice

  const tooLate = ring.expiresAt <= deps.now();
  if (tooLate || isBusy(current)) {
    if (shownBySystem) deps.system.end(ring.ringId, 'missed');
    return;
  }

  dispatch({
    type: 'RING',
    call: { interactionId: ring.interactionId, assignmentId: ring.assignmentId, label: ring.caller, queueName: '' },
    ring: { ringId: ring.ringId, expiresAt: ring.expiresAt },
  });
  if (!shownBySystem) deps.system.showIncoming(ring.ringId, ring.caller, ring.expiresAt);
  void acknowledge(ring);
  Sentry.addBreadcrumb({ category: 'call', message: 'ring' });
}

/** Tell the server the phone is ringing, signing in first if the push woke a killed app. */
async function acknowledge(ring: IncomingRing) {
  try {
    if (ring.org && !(await ensureBackgroundSession(ring.org))) return;
    await ackRing(ring.ringId);
  } catch {
    // Best effort: without the ack the server moves the offer on after 8 s.
  }
}

/** Answer from CallKit, the Android notification, the ringing screen or the Desk card. */
export function answerRing() {
  const current = state();
  if (current.phase !== 'ringing' || !current.call) return Promise.resolve(false);
  const call = current.call;
  dispatch({ type: 'ANSWER' });
  return join(call, () => acceptToken(call.assignmentId), true);
}

/** Decline: stop ringing here and give the call to the next agent. */
export async function rejectRing() {
  const current = state();
  if (current.phase !== 'ringing' || !current.call) return;
  const { assignmentId } = current.call;
  dispatch({ type: 'END', reason: 'declined', at: deps.now() });
  await declineRing(assignmentId).catch(() => undefined);
}

/** The server stopped the ring: answered elsewhere, declined on another screen, or expired. */
export function stopRinging(match: { ringId?: string; assignmentId?: string; reason: string }) {
  const current = state();
  if (current.phase !== 'ringing') return;
  const same = current.ring?.ringId === match.ringId || current.call?.assignmentId === match.assignmentId;
  if (!same) return;
  const reason: EndReason = match.reason === 'accepted' ? 'answered_elsewhere' : 'missed';
  dispatch({ type: 'END', reason, at: deps.now() });
}

// --- Crash recovery (M07) ------------------------------------------------------------

/** Crash recovery on boot (MOB-CALL-31): offer "Rejoin call" if the server still has our leg. */
export async function checkForRejoin() {
  if (isBusy(state())) return;
  const [call] = await activeCalls().catch(() => []);
  if (!call) return;
  dispatch({
    type: 'REJOIN_OFFERED',
    call: {
      interactionId: call.interaction_id,
      assignmentId: call.assignment_id,
      label: call.customer_label || 'Customer',
      queueName: call.queue_name,
    },
    until: call.rejoin_until ? call.rejoin_until * 1000 : null,
  });
}

export function rejoin() {
  const offered = state().rejoin;
  if (!offered) return Promise.resolve(false);
  dispatch({ type: 'REJOIN_DISMISSED' });
  return startOutgoing(offered, () => rejoinCall(offered.interactionId));
}

export function dismissRejoin() {
  dispatch({ type: 'REJOIN_DISMISSED' });
}

// --- In-call controls ----------------------------------------------------------------

export async function hangUp() {
  const current = state();
  if (!isLive(current) || !current.call) return;
  // A supervisor leaves without ending the call (the intervention is stopped in finish).
  // An agent tells the server first, so the leave isn't mistaken for a dropped phone.
  if (!current.call.intervention) await endCall(current.call.interactionId).catch(() => undefined);
  dispatch({ type: 'END', reason: 'local', at: deps.now() });
}

export function toggleMute() {
  const current = state();
  if (!isLive(current)) return;
  const muted = !current.muted;
  dispatch({ type: 'MUTE', muted });
  if (current.uuid) deps.system.setMuted(current.uuid, muted);
}

export async function toggleHold(): Promise<{ ok: boolean; holdAudio?: boolean }> {
  const current = state();
  if (!current.call || (current.phase !== 'active' && current.phase !== 'reconnecting')) return { ok: false };
  const next = !current.onHold;
  useCall.setState({ busy: true });
  try {
    const result = await setHold(current.call.interactionId, next);
    dispatch({ type: 'HOLD', onHold: next });
    if (current.uuid) deps.system.setOnHold(current.uuid, next);
    Sentry.addBreadcrumb({ category: 'call', message: next ? 'hold' : 'resume' });
    return { ok: true, holdAudio: result.hold_audio };
  } catch {
    return { ok: false };
  } finally {
    useCall.setState({ busy: false });
  }
}

export async function toggleSpeaker() {
  const current = state();
  if (!isLive(current)) return;
  const speaker = !current.speaker;
  await deps.media.setSpeaker(speaker).catch(() => undefined);
  dispatch({ type: 'SPEAKER', speaker });
}

export function showRoutePicker() {
  void deps.media.showRoutePicker().catch(() => undefined);
}

export async function sendDigit(key: DtmfKey) {
  if (state().phase !== 'active') return;
  await deps.media.sendDtmf(dtmfCode(key), key).catch(() => undefined);
}

// --- Interventions (M09) -------------------------------------------------------------

type Outcome = { ok: true } | { ok: false; error: string };

function problem(error: unknown, fallback: string): Outcome {
  return { ok: false, error: error instanceof ApiError && error.status < 500 ? error.message : fallback };
}

/**
 * A supervisor joins a live call. It runs like any call (system call UI, call pill, works with
 * the phone locked), but Monitor connects without a microphone at all.
 */
export async function joinAsSupervisor(
  target: { interactionId: string; label: string },
  mode: InterventionMode,
): Promise<Outcome> {
  if (isBusy(state())) return { ok: false, error: 'Finish your current call first.' };
  let started;
  try {
    started = await startIntervention(target.interactionId, mode);
  } catch (error) {
    return problem(error, 'Couldn’t join the call. Try again.');
  }
  const { token, media_url: url } = started;
  if (!token || !url) return { ok: false, error: 'This conversation has no live audio to join.' };

  const call: CallInfo = {
    interactionId: target.interactionId,
    assignmentId: '',
    label: target.label,
    queueName: '',
    intervention: { id: started.id, agentName: started.agent_name },
  };
  dispatch({ type: 'START', call, uuid: Crypto.randomUUID(), mode: started.mode });
  const joined = await join(call, async () => ({ token, media_url: url }), false, {
    route: `/intervention/${target.interactionId}`,
    publishMic: speaks(started.mode),
  });
  if (!joined) {
    // No error means they left while it was connecting: nothing to tell them.
    const { error } = state();
    return error ? { ok: false, error } : { ok: true };
  }
  if (speaks(started.mode)) void syncIntervention(started.id).catch(() => undefined);
  return { ok: true };
}

/**
 * Switch mode in place (no rejoin). Optimistic: the screen and the mic change at once, and roll
 * back if the server refuses. Moving to Monitor closes the mic before the server is asked.
 */
export async function changeMode(mode: InterventionMode): Promise<Outcome> {
  const current = state();
  const id = current.call?.intervention?.id;
  if (!id || !isLive(current) || !current.mode || current.mode === mode) return { ok: true };
  const previous = current.mode;
  dispatch({ type: 'MODE', mode });
  try {
    await changeInterventionMode(id, mode);
    if (speaks(mode)) {
      // Now allowed to publish: open the mic, then have the server set who hears it.
      await deps.media.setMic(micOpen(state()));
      await syncIntervention(id);
    }
    return { ok: true };
  } catch (error) {
    dispatch({ type: 'MODE', mode: previous });
    return problem(error, 'Couldn’t change mode. You’re still in ' + previous + '.');
  }
}

/** On the agent's own call: a supervisor started, changed or ended an intervention. */
export function noteSupervisor(interactionId: string, mode: InterventionMode | null) {
  if (state().call?.interactionId !== interactionId) return;
  const before = state().supervisorMode;
  dispatch({ type: 'SUPERVISOR', mode });
  // Screen-reader users hear it as it happens, not only when they find the banner (M13).
  const after = state().supervisorMode;
  if (after !== before) announce(after ? agentAudienceCopy(after) : 'Your supervisor left the call.');
}

// --- Ending --------------------------------------------------------------------------

const SYSTEM_END: Record<EndReason, SystemEndReason> = {
  local: 'local',
  remote: 'remote',
  network: 'failed',
  failed: 'failed',
  answered_elsewhere: 'answered_elsewhere',
  declined: 'declined',
  missed: 'missed',
};

/** Reasons that had a conversation with the customer, so wrap-up follows (MOB-CALL-30). */
const NEEDS_WRAP_UP: EndReason[] = ['local', 'remote', 'network'];

/** After the call ends: leave LiveKit, end the system call, release audio, open wrap-up. */
async function finish(reason: EndReason) {
  const { uuid, call } = state();
  await deps.media.disconnect().catch(() => undefined);
  await deps.media.stopAudio().catch(() => undefined);
  if (uuid) deps.system.end(uuid, SYSTEM_END[reason]);
  Sentry.addBreadcrumb({ category: 'call', message: 'ended', data: { reason } });
  if (call?.intervention) {
    // Supervisors have no wrap-up; the server closes the intervention (idempotent).
    void stopIntervention(call.intervention.id).catch(() => undefined);
    return;
  }
  if (call && NEEDS_WRAP_UP.includes(reason)) router.replace(`/wrap-up/${call.interactionId}`);
}

/** Clear an ended call (after the agent has seen the end state). */
export function resetCall() {
  dispatch({ type: 'RESET' });
  useCall.setState({ quality: 'unknown', busy: false });
}
