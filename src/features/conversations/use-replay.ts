import * as Sentry from '@sentry/react-native';
import { useEffect, useRef } from 'react';

import { useConversation, useQuality, useRecordings, useSummary, useTimeline, useTools, useTranscripts } from './api';

/** Everything the replay screen loads for one conversation. */
export function useReplay(id: string) {
  const conversation = useConversation(id);
  const timeline = useTimeline(id);
  const transcripts = useTranscripts(id);
  const recordings = useRecordings(id);
  const summary = useSummary(id);
  const quality = useQuality(id);
  const tools = useTools(id);

  /** Pull to refresh. */
  function refresh() {
    void conversation.refetch();
    void timeline.refetch();
    void transcripts.refetch();
    void tools.refetch();
    void summary.refetch();
    void recordings.refetch();
    void quality.refetch();
  }

  return { conversation, timeline, transcripts, recordings, summary, quality, tools, refresh };
}

/** Replay load span: open → timeline visible (M05 §8). No ids or content on the span. */
export function useReplayLoadSpan(id: string, timeline: { data?: unknown; error: unknown }) {
  const span = useRef<ReturnType<typeof Sentry.startInactiveSpan> | null>(null);
  useEffect(() => {
    span.current = Sentry.startInactiveSpan({ name: 'replay.load', op: 'ui.load' });
    return () => span.current?.end();
  }, [id]);
  useEffect(() => {
    if (timeline.data === undefined && !timeline.error) return;
    span.current?.setAttribute('outcome', timeline.error ? 'error' : 'ok');
    span.current?.end();
    span.current = null;
  }, [timeline.data, timeline.error]);
}
