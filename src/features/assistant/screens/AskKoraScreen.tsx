import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { onlineManager } from '@tanstack/react-query';
import { useInterrupt, useRenderToolCall } from '@copilotkit/react-native/headless';
import { GenerativeUIActivity, isGenerativeUIActivity } from '@copilotkit/react-native/generative-ui';

import { haptic } from '@/lib/haptics';
import { makeStyles, textStyle, useTheme } from '@/theme';
import { Button, IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { answersWithSurfaces, finalAnswers } from '../answers';
import { useSuggestions } from '../api';
import { useAskStore } from '../askStore';
import { AnswerBubble } from '../components/AnswerBubble';
import { PlanCard } from '../components/PlanCard';
import { AnswerFeedback } from '../components/AnswerFeedback';
import { SaveAnswer } from '../components/SaveAnswer';
import { HowIGotThis } from '../components/HowIGotThis';
import { ThreadList } from '../components/ThreadList';
import { MyPlans } from '../components/MyPlans';
import { loadPlans, readPlanInterrupt, usePlanStore } from '../plan';
import { usePageContextStore, useComposedContext, type ComposedContext } from '../pageContext';
import { useProvenanceStore } from '../provenance';
import { AGENT_ID, useAskChat } from '../useAskChat';
import { PhotoChip, ShareControl } from '../share/ShareControl';
import { useDictation } from '../useDictation';
import { VoicePanel } from '../voice/VoicePanel';
import { useVoiceStore } from '../voice/voiceStore';

function useOnline() {
  return useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline(),
  );
}

/**
 * The Ask Kora conversation (ASK-UX-05, ASK-MOB-01–03): in the sheet from any tab's header, and as the
 * Ask tab. Context chips show what Kora receives; offline, past conversations stay readable but nothing
 * can be sent (ASK-MOB-50).
 */
export function AskKoraScreen() {
  'use no memo';
  const styles = useStyles();
  const context = useComposedContext();
  const page = usePageContextStore((s) => s.page);
  const chat = useAskChat(context);
  const online = useOnline();
  const [view, setView] = useState<'chat' | 'threads'>('chat');
  const newThread = useAskStore((s) => s.newThread);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      testID="ask-kora"
    >
      <View style={styles.toolbar}>
        <Text variant="headline" style={styles.title}>
          Ask Kora
        </Text>
        <IconButton
          icon="history"
          accessibilityLabel={view === 'threads' ? 'Back to the conversation' : 'Conversations'}
          onPress={() => setView(view === 'threads' ? 'chat' : 'threads')}
          testID="kora-history"
        />
        <IconButton
          icon="compose"
          accessibilityLabel="New conversation"
          onPress={() => {
            newThread();
            setView('chat');
          }}
          testID="kora-new-thread"
        />
      </View>
      {view === 'threads' ? (
        <View style={styles.threads}>
          <ThreadList onPicked={() => setView('chat')}>
            <MyPlans onPicked={() => setView('chat')} />
          </ThreadList>
        </View>
      ) : (
        <>
          <Conversation chat={chat} page={page} />
          {!online ? (
            <View style={styles.offline} testID="kora-offline">
              <Icon name="offline" size={16} color="textMuted" />
              <Text variant="footnote" color="textMuted">
                {"You're offline. You can read past conversations; ask again when you're back online."}
              </Text>
            </View>
          ) : null}
          <ContextChips context={context} />
          <PhotoChip />
          <ComposerOrVoice chat={chat} disabled={!online} />
        </>
      )}
    </KeyboardAvoidingView>
  );
}

type Chat = ReturnType<typeof useAskChat>;

function NowLookingAt({ label }: { label: string }) {
  return (
    <Text variant="footnote" color="textMuted" style={{ textAlign: 'center' }} testID="kora-moved">
      Now looking at: {label}
    </Text>
  );
}

/** Questions asked from a different page than the one before, with that page's label (ASK-UX-11). */
export function movedBefore(
  messages: readonly { id: string; role: string }[],
  labels: Record<string, string>,
): Map<string, string> {
  const moved = new Map<string, string>();
  let previous: string | undefined;
  for (const message of messages) {
    if (message.role !== 'user') continue;
    const label = labels[message.id];
    if (!label) continue;
    if (previous && label !== previous) moved.set(message.id, label);
    previous = label;
  }
  return moved;
}

function Conversation({ chat, page }: { chat: Chat; page: string | null }) {
  'use no memo';
  const styles = useStyles();
  const { agent } = chat;
  const suggestions = useSuggestions(page);
  const scroller = useRef<ScrollViewInstance>(null);
  const renderToolCall = useRenderToolCall();
  const provenance = useProvenanceStore((state) => state.byQuestion);

  const interrupt = useInterrupt({
    agentId: AGENT_ID,
    renderInChat: false,
    enabled: (event) => readPlanInterrupt(event.value) !== null,
    render: ({ event, resolve }) => {
      const pause = readPlanInterrupt(event.value);
      return pause ? (
        <PlanCard
          key={String(event.value)}
          planId={pause.plan_id}
          initial={pause.plan}
          pauseError={pause.error}
          onDecide={(decision) => resolve(decision)}
        />
      ) : (
        <></>
      );
    },
  });
  const threadId = useAskStore((state) => state.threadId);
  const plans = usePlanStore((state) => state.plans);
  useEffect(() => {
    void loadPlans(threadId).catch(() => undefined);
  }, [threadId]);
  // Plans stay where they were proposed: decided ones tick as their steps
  // run, and one still waiting (say after the app reopened) can be decided
  // there. A thread waits on one plan at a time: while the live pause shows
  // it, the thread doesn't show it again.
  const paused = Boolean(interrupt);
  const threadPlans = new Map<string, string>();
  Object.values(plans).forEach((plan) => {
    if (plan.thread_id !== threadId || !plan.source_call_id) return;
    if (plan.status === 'awaiting_user' && paused) return;
    threadPlans.set(plan.source_call_id, plan.id);
  });

  const messages = agent.messages;
  const running = agent.isRunning;
  const last = messages[messages.length - 1];
  const lastAnswer = last?.role === 'assistant' && typeof last.content === 'string' ? last : null;
  const hasQuestions = messages.some((message) => message.role === 'user');
  const offers = !hasQuestions
    ? (suggestions.data?.starters ?? [])
    : !running && lastAnswer
      ? (suggestions.data?.follow_ups ?? [])
      : [];

  const moved = movedBefore(messages, chat.labels);
  const answers = finalAnswers(messages);
  const saveable = answersWithSurfaces(messages);
  return (
    <ScrollView
      ref={scroller}
      style={styles.messagesScroll}
      contentContainerStyle={styles.messages}
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}
      testID="kora-messages"
    >
      {!hasQuestions ? (
        <Text variant="body" color="textMuted">
          Ask about this screen, your team or your numbers.
        </Text>
      ) : null}
      {messages.map((message) => {
        if (isGenerativeUIActivity(message)) {
          return <GenerativeUIActivity key={message.id} message={message} agent={agent} />;
        }
        // Clarifying questions (choose, confirm) are tool calls the app draws.
        const asks =
          message.role === 'assistant'
            ? (message.toolCalls ?? []).map((toolCall) =>
                renderToolCall({
                  toolCall,
                  toolMessage: messages.find(
                    (other) => other.role === 'tool' && other.toolCallId === toolCall.id,
                  ) as Parameters<typeof renderToolCall>[0]['toolMessage'],
                }),
              )
            : [];
        const planId = message.role === 'assistant' ? threadPlans.get(message.toolCalls?.[0]?.id ?? '') : undefined;
        if (planId) {
          const waiting = plans[planId]?.status === 'awaiting_user';
          return (
            <View key={message.id} style={styles.answer}>
              {typeof message.content === 'string' && message.content ? <AnswerBubble text={message.content} /> : null}
              <PlanCard
                planId={planId}
                onDecide={waiting && !running ? (decision) => chat.resume(decision) : undefined}
              />
            </View>
          );
        }
        if (asks.some(Boolean) && !message.content) {
          return <View key={message.id}>{asks}</View>;
        }
        if (message.role !== 'user' && message.role !== 'assistant') return null;
        if (typeof message.content !== 'string' || !message.content) return null;
        if (message.role === 'user') {
          const label = moved.get(message.id);
          return (
            <View key={message.id} style={styles.question}>
              {label ? <NowLookingAt label={label} /> : null}
              <Text variant="body" style={styles.userMessage} testID="kora-question">
                {message.content}
              </Text>
            </View>
          );
        }
        const settled = !(running && message === lastAnswer);
        const question = answers.get(message.id);
        return (
          <View key={message.id} style={styles.answer}>
            <AnswerBubble text={message.content} streaming={!settled} />
            {settled && question ? <HowIGotThis entries={provenance[question] ?? []} /> : null}
            {settled && saveable.has(message.id) ? <SaveAnswer messageId={message.id} /> : null}
            {settled ? <AnswerFeedback messageId={message.id} page={page} /> : null}
          </View>
        );
      })}
      {chat.movedTo ? <NowLookingAt label={chat.movedTo} /> : null}
      {interrupt}
      {running ? (
        <Text variant="footnote" color="textMuted" testID="kora-status" accessibilityLiveRegion="polite">
          {chat.toolLabel ? `${chat.toolLabel}…` : 'Thinking…'}
        </Text>
      ) : null}
      {chat.notice ? (
        <Text variant="footnote" testID="kora-notice">
          {chat.notice}
        </Text>
      ) : null}
      {chat.error ? (
        <Text variant="footnote" color="critical" testID="kora-error">
          {chat.error}
        </Text>
      ) : null}
      {offers.length ? (
        <View style={styles.suggestions} testID="kora-suggestions">
          {offers.map((text) => (
            <Button
              key={text}
              title={text}
              variant="secondary"
              disabled={!chat.isReady}
              onPress={() => chat.send(text)}
            />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

function ContextChips({ context }: { context: ComposedContext }) {
  const styles = useStyles();
  const removeChip = usePageContextStore((s) => s.removeChip);
  const contextOff = usePageContextStore((s) => s.contextOff);
  const setContextOff = usePageContextStore((s) => s.setContextOff);
  return (
    <View style={styles.chips} testID="kora-chips">
      {context.chips.map((chip) => (
        <View key={chip.key} style={styles.chip} testID={`kora-chip-${chip.key}`}>
          <Text variant="footnote" numberOfLines={1} style={{ flexShrink: 1 }}>
            {chip.label}
          </Text>
          <IconButton
            icon="close"
            size={14}
            accessibilityLabel={`Don't send ${chip.label}`}
            onPress={() => removeChip(chip.key)}
          />
        </View>
      ))}
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: contextOff }}
        onPress={() => setContextOff(!contextOff)}
        style={[styles.chip, contextOff && styles.chipOn]}
        testID="kora-context-off"
      >
        <Text variant="footnote">No page context</Text>
      </Pressable>
    </View>
  );
}

/** The message box, or voice mode in its place while it is on. */
function ComposerOrVoice({ chat, disabled }: { chat: Chat; disabled: boolean }) {
  const styles = useStyles();
  const voice = useVoiceStore((s) => s.requested);
  const error = useVoiceStore((s) => s.error);
  if (voice) return <VoicePanel />;
  return (
    <View>
      {error ? (
        <Text variant="footnote" color="textMuted" style={styles.dictationError} testID="kora-voice-error">
          {error}
        </Text>
      ) : null}
      <Composer chat={chat} disabled={disabled} />
    </View>
  );
}

/** Return sends; dictation fills the box and never sends on its own (ASK-UX-15, ASK-MOB-20). */
function Composer({ chat, disabled }: { chat: Chat; disabled: boolean }) {
  const styles = useStyles();
  const theme = useTheme();
  const draft = useAskStore((s) => s.draft);
  const setDraft = useAskStore((s) => s.setDraft);
  const dictation = useDictation(draft, setDraft);
  const startVoice = useVoiceStore((s) => s.start);
  const running = chat.agent.isRunning;

  const send = () => {
    if (disabled) return;
    if (chat.send(draft)) {
      setDraft('');
      haptic.selection();
    }
  };

  return (
    <View>
      {dictation.error ? (
        <Text variant="footnote" color="critical" style={styles.dictationError}>
          {dictation.error}
        </Text>
      ) : null}
      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={disabled ? 'Offline' : chat.isReady ? 'Ask Kora' : 'Connecting…'}
          placeholderTextColor={theme.colors.textMuted}
          editable={!disabled}
          multiline
          submitBehavior="submit"
          returnKeyType="send"
          onSubmitEditing={send}
          accessibilityLabel="Message Ask Kora"
          style={styles.input}
          testID="kora-input"
        />
        <ShareControl disabled={disabled || running} />
        <IconButton
          icon={dictation.listening ? 'micOff' : 'mic'}
          accessibilityLabel={dictation.listening ? 'Stop dictation' : 'Dictate'}
          disabled={disabled}
          onPress={() => (dictation.listening ? dictation.stop() : void dictation.start())}
          testID="kora-dictate"
        />
        <IconButton
          icon="waveform"
          accessibilityLabel="Talk to Kora"
          disabled={disabled || !chat.isReady || running}
          onPress={startVoice}
          testID="kora-talk"
        />
        {running ? (
          <IconButton icon="hold" accessibilityLabel="Stop" onPress={chat.stop} testID="kora-stop" />
        ) : (
          <IconButton
            icon="send"
            color="brandText"
            accessibilityLabel="Send"
            disabled={disabled || !chat.isReady || !draft.trim()}
            onPress={send}
            testID="kora-send"
          />
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.canvas },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    paddingHorizontal: t.space.lg,
    paddingTop: t.space.lg,
    paddingBottom: t.space.sm,
  },
  title: { flex: 1 },
  messagesScroll: { flex: 1 },
  messages: { padding: t.space.lg, gap: t.space.md },
  question: { gap: t.space.sm },
  answer: { gap: t.space.xs },
  threads: { flex: 1 },
  userMessage: {
    alignSelf: 'flex-end',
    backgroundColor: t.colors.sunken,
    borderRadius: t.radius.control,
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.sm,
  },
  suggestions: { gap: t.space.sm, alignItems: 'flex-start' },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    paddingHorizontal: t.space.lg,
    paddingVertical: t.space.sm,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs, paddingHorizontal: t.space.lg },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xs,
    maxWidth: '100%',
    borderRadius: 999,
    backgroundColor: t.colors.sunken,
    paddingVertical: 2,
    paddingHorizontal: t.space.sm,
  },
  chipOn: { borderWidth: 1, borderColor: t.colors.textPrimary },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: t.space.sm,
    margin: t.space.lg,
    padding: t.space.sm,
    borderRadius: t.radius.control,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  input: { ...textStyle('body'), flex: 1, maxHeight: 140, minHeight: 36, color: t.colors.textPrimary },
  dictationError: { paddingHorizontal: t.space.lg },
}));
