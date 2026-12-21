import { useEffect, useRef, useState } from 'react';
import * as Crypto from 'expo-crypto';
import { useAgent, useCopilotKit } from '@copilotkit/react-native/headless';
import { useQueryClient } from '@tanstack/react-query';

import { qk } from '@/api/query-keys';
import { useSession } from '@/stores/session';

import { useAskStore } from './askStore';
import { answerWaitingQuestion } from './screen/confirm';
import { useScreenStore } from './screen/store';
import { markSent } from './screen/turn';
import { messageContent, withoutPictures } from './share/frameMath';
import { useShareStore } from './share/shareStore';
import { usePageContextStore, type ComposedContext } from './pageContext';
import { PROVENANCE_EVENT, readProvenance, useProvenanceStore } from './provenance';
import { toolLabelAfter } from './toolStatus';
import { useThreadHistory } from './useThreadHistory';

export const AGENT_ID = 'ask_kora';

/**
 * One Ask Kora conversation: the agent, its history, sending, stopping, the status line and notices,
 * and the page each question was asked from ("Now looking at" lines, ASK-UX-11). The sheet and the Ask
 * tab both use it, for the conversation the ask store names.
 */
export function useAskChat(context: ComposedContext) {
  // The SDK mutates `agent` in place and re-renders through useAgent; the React Compiler would memoize on
  // the unchanged `agent` reference and never show new messages.
  'use no memo';
  const threadId = useAskStore((s) => s.threadId);
  const { agent, isReady } = useAgent({ agentId: AGENT_ID });
  const { copilotkit } = useCopilotKit();
  const queryClient = useQueryClient();
  const org = useSession((s) => s.principal?.organisationId ?? '');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toolLabel, setToolLabel] = useState<string | null>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [anchorKey, setAnchorKey] = useState(context.key);

  useThreadHistory(agent, threadId, ({ contexts, provenance }) => {
    setLabels(contexts);
    setAnchorKey(context.key);
    useProvenanceStore.getState().load(provenance);
  });

  useEffect(() => {
    const subscription = agent.subscribe({
      onCustomEvent: ({ event }) => {
        const value = event.value as { message?: string } | undefined;
        if (event.name === 'kora.notice' && value?.message) setNotice(value.message);
        if (event.name === PROVENANCE_EVENT) addProvenance(agent.messages, event.value);
        setToolLabel((current) => toolLabelAfter(current, event));
      },
      onRunFinalized: () => setToolLabel(null),
      onRunErrorEvent: () => setError('Ask Kora could not finish this answer. Try again.'),
    });
    return () => subscription.unsubscribe();
  }, [agent]);

  const send = (text: string): boolean => {
    const content = text.trim();
    if (!content || !isReady || agent.isRunning) return false;
    setNotice(null);
    setError(null);
    const id = Crypto.randomUUID();
    // Kora may save for the user only in a turn the user sent (AK21, ASK-ACT-21), and a reply to
    // "Save these changes?" is read before Kora hears it.
    markSent(id);
    void answerWaitingQuestion(content);
    const users = agent.messages.filter((message) => message.role === 'user');
    const previous = users.length ? labels[users[users.length - 1].id] : undefined;
    // Same page as the last question: reuse its label (maybe the server's wording), so no false line.
    const label = context.key === anchorKey ? (previous ?? context.label) : context.label;
    setLabels((current) => ({ ...current, [id]: label }));
    setAnchorKey(context.key);
    // A shared photo goes with this one message and is seen once; the box is used up too (AK19).
    const frames = useShareStore.getState().takeForMessage();
    usePageContextStore.getState().setArea(null);
    agent.setMessages(withoutPictures(agent.messages));
    agent.addMessage({ id, role: 'user', content: messageContent(content, frames) });
    copilotkit
      .runAgent({ agent })
      .catch(() => setError('Ask Kora could not answer. Try again.'))
      .finally(() => void queryClient.invalidateQueries({ queryKey: qk.assistantThreads(org) }));
    return true;
  };

  /** Answer a pause the screen no longer holds, such as a plan still
   * waiting after the app reopened: the run picks up where it stopped. */
  const resume = (answer: unknown): boolean => {
    if (!isReady || agent.isRunning) return false;
    setNotice(null);
    setError(null);
    copilotkit
      .runAgent({ agent, forwardedProps: { command: { resume: answer } } })
      .catch(() => setError('Ask Kora could not carry on. Try again.'))
      .finally(() => void queryClient.invalidateQueries({ queryKey: qk.assistantThreads(org) }));
    return true;
  };

  const stop = () => copilotkit.stopAgent({ agent });

  // A tap on the confirm strip tells Kora through this conversation (AK21). The hook hands the screen a
  // stable sender that always calls the latest `send`.
  const latestSend = useRef(send);
  useEffect(() => {
    latestSend.current = send;
  });
  useEffect(() => {
    const sender = (text: string) => latestSend.current(text);
    useScreenStore.setState({ sender });
    return () => useScreenStore.setState((state) => (state.sender === sender ? { sender: null } : state));
  }, []);
  const hasQuestions = agent.messages.some((message) => message.role === 'user');

  return {
    agent,
    isReady,
    send,
    resume,
    stop,
    labels,
    notice,
    error,
    toolLabel,
    /** Where the user is now, when that differs from the conversation's last page. */
    movedTo: hasQuestions && context.key !== anchorKey ? context.label : null,
  };
}

/** A lookup belongs to the question being answered: the latest user message. */
function addProvenance(messages: readonly { id: string; role: string }[], value: unknown) {
  const entry = readProvenance(value);
  const question = [...messages].reverse().find((message) => message.role === 'user');
  if (entry && question) useProvenanceStore.getState().add(question.id, entry);
}
