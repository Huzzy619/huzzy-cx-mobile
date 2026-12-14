import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { noteDiagnostic } from '@/lib/diagnostics';

import { fetchThreadHistory, type ThreadHistory } from './api';
import type { ProvenanceEntry } from './provenance';

/** What a history load gives the conversation besides its messages, by user message id. */
export type LoadedExtras = {
  /** The page each question was asked from. */
  contexts: Record<string, string>;
  /** What was looked up for each question's answer ("How I got this"). */
  provenance: Record<string, ProvenanceEntry[]>;
};

const NO_EXTRAS: LoadedExtras = { contexts: {}, provenance: {} };

/** The part of the CopilotKit agent this hook uses. */
export type ThreadAgent = {
  threadId: string;
  isRunning: boolean;
  setMessages: (messages: never[]) => void;
};

/**
 * Keeps the agent on `threadId` and its messages in step with the API (ASK-AGUI-42):
 *
 * - on a thread switch, the agent is cleared and the thread's history loaded;
 * - when the app comes back to the foreground, the history is loaded again, because a run that was
 *   going when the app went to the background still finished and was saved on the server.
 *
 * A load never replaces the messages of a run in progress.
 */
export function useThreadHistory(agent: ThreadAgent, threadId: string, onLoaded?: (extras: LoadedExtras) => void) {
  const agentRef = useRef(agent);
  const onLoadedRef = useRef(onLoaded);
  useEffect(() => {
    onLoadedRef.current = onLoaded;
  });
  const loaded = useRef<string | null>(null);

  // The agent object is replaced once the runtime is reached; keep each one on the thread.
  useEffect(() => {
    agentRef.current = agent;
    pinToThread(agent, threadId);
  }, [agent, threadId]);

  useEffect(() => {
    const load = async () => {
      let history: ThreadHistory | null;
      try {
        history = await fetchThreadHistory(threadId);
      } catch {
        noteDiagnostic('ask-kora history failed');
        return;
      }
      const latest = agentRef.current;
      // Drop the answer if the user moved to another thread or a run started meanwhile.
      if (!history || loaded.current !== threadId || latest.isRunning) return;
      latest.setMessages(history.messages as never[]);
      onLoadedRef.current?.({ contexts: history.contexts ?? {}, provenance: history.provenance ?? {} });
    };

    if (loaded.current !== null && loaded.current !== threadId) {
      agentRef.current.setMessages([]);
      onLoadedRef.current?.(NO_EXTRAS);
    }
    loaded.current = threadId;
    void load();

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    return () => subscription.remove();
  }, [threadId]);
}

/** The SDK's agent is a mutable object: its runs go to whatever thread it points at. */
function pinToThread(agent: ThreadAgent, threadId: string) {
  agent.threadId = threadId;
}
