import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { api, ApiError, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { useSession } from '@/stores/session';

export type Conversation = components['schemas']['InteractionRead'];
export type ConversationPage = components['schemas']['PagedInteractionRead'];
export type TimelineItem = components['schemas']['TimelineItemOut'];
export type Transcript = components['schemas']['TranscriptRead'];
export type TranscriptTurn = components['schemas']['TranscriptTurn'];
export type Recording = components['schemas']['RecordingRead'];
export type Summary = components['schemas']['InteractionSummaryRead'];
export type ToolCall = components['schemas']['InteractionToolOut'];
export type Evaluation = components['schemas']['QualityEvaluationOut'];

export type ConversationView = 'mine' | 'all' | 'escalated' | 'simulations';
export type ConversationFilters = {
  view: ConversationView;
  q: string;
  channel: string | null;
  status: string | null;
  customerId?: string | null;
};

export const DEFAULT_FILTERS: ConversationFilters = { view: 'all', q: '', channel: null, status: null };
const PAGE_SIZE = 30;

function useOrg() {
  return useSession((s) => s.principal?.organisationId ?? '');
}

/** Filters → API query (empty values left out so the cache key stays stable). */
export function listQuery(filters: ConversationFilters, page: number) {
  const query: Record<string, string | number> = { page, page_size: PAGE_SIZE };
  if (filters.view !== 'all') query.view = filters.view;
  const q = filters.q.trim();
  if (q) query.q = q;
  if (filters.channel) query.channel = filters.channel;
  if (filters.status) query.status = filters.status;
  if (filters.customerId) query.customer_id = filters.customerId;
  return query;
}

export function nextPage(last: ConversationPage): number | undefined {
  return last.page * last.page_size < last.count ? last.page + 1 : undefined;
}

/** Infinite list, 30 rows a page. Persisted (offline reading); frames invalidate it. */
export function useConversations(filters: ConversationFilters) {
  const org = useOrg();
  return useInfiniteQuery({
    queryKey: [...qk.interactions(org), 'list', listQuery(filters, 0)],
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/interactions', {
          params: { query: listQuery(filters, pageParam) },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: nextPage,
    enabled: Boolean(org),
  });
}

export function rowsOf(pages: ConversationPage[] | undefined): Conversation[] {
  const seen = new Set<string>();
  const rows: Conversation[] = [];
  for (const page of pages ?? []) {
    for (const row of page.items) {
      if (seen.has(row.id)) continue; // a new row shifted the pages
      seen.add(row.id);
      rows.push(row);
    }
  }
  return rows;
}

export function useConversation(id: string) {
  const org = useOrg();
  return useQuery({
    queryKey: qk.interaction(org, id),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/interactions/{interaction_id}', {
          params: { path: { interaction_id: id } },
        }),
      ),
    enabled: Boolean(org && id),
  });
}

/** 403 means "your role can't see this part", not a failure: the tab says so instead. */
export function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403;
}

function useReplayPart<T>(id: string, part: Parameters<typeof qk.replay>[2], fetcher: () => Promise<T>) {
  const org = useOrg();
  return useQuery({
    queryKey: qk.replay(org, id, part),
    queryFn: fetcher,
    enabled: Boolean(org && id),
    retry: (count, error) => !isForbidden(error) && count < 2,
  });
}

export function useTimeline(id: string) {
  return useReplayPart(id, 'timeline', async () =>
    unwrap(
      await api.GET('/api/v1/{organisation_id}/interactions/{interaction_id}/timeline', {
        params: { path: { interaction_id: id } },
      }),
    ),
  );
}

export function useTranscripts(id: string) {
  return useReplayPart(id, 'transcripts', async () =>
    unwrap(
      await api.GET('/api/v1/{organisation_id}/interactions/{interaction_id}/transcripts', {
        params: { path: { interaction_id: id } },
      }),
    ),
  );
}

export function useRecordings(id: string) {
  return useReplayPart(id, 'recordings', async () =>
    unwrap(
      await api.GET('/api/v1/{organisation_id}/interactions/{interaction_id}/recordings', {
        params: { path: { interaction_id: id } },
      }),
    ),
  );
}

export function useSummary(id: string) {
  return useReplayPart(id, 'summary', async () => {
    const { data, error, response } = await api.GET('/api/v1/{organisation_id}/interactions/{interaction_id}/summary', {
      params: { path: { interaction_id: id } },
    });
    if (response.status === 404) return null; // no summary yet
    return unwrap({ data, error, response });
  });
}

export function useTools(id: string) {
  return useReplayPart(id, 'tools', async () =>
    unwrap(
      await api.GET('/api/v1/{organisation_id}/interactions/{interaction_id}/tools', {
        params: { path: { interaction_id: id }, query: { page_size: 100 } },
      }),
    ),
  );
}

export function useQuality(id: string) {
  return useReplayPart(id, 'quality', async () =>
    unwrap(
      await api.GET('/api/v1/{organisation_id}/interactions/quality', {
        params: { query: { interaction_id: id, page_size: 5 } },
      }),
    ),
  );
}

/** A short-lived signed URL; fetched on play, never cached or stored. */
export async function playbackUrl(interactionId: string, recordingId: string) {
  return unwrap(
    await api.GET('/api/v1/{organisation_id}/interactions/{interaction_id}/recordings/{recording_id}/playback', {
      params: { path: { interaction_id: interactionId, recording_id: recordingId } },
    }),
  );
}

// --- Pure helpers ------------------------------------------------------------------

export type Speaker = 'customer' | 'ai' | 'agent' | 'system';
/** `atSeconds` counts from the recording's start (or the call's when there is none), so it can seek. */
export type Turn = { speaker: Speaker; text: string; atSeconds?: number | null; interrupted?: boolean };

export const SPEAKERS: Record<string, Speaker> = {
  user: 'customer',
  customer: 'customer',
  caller: 'customer',
  assistant: 'ai',
  ai: 'ai',
  agent: 'agent',
  human: 'agent',
  system: 'system',
};

/**
 * Transcripts are `role: text` lines (huzzy-cx-api artifacts.lines_from_history). Lines without
 * a role continue the previous turn.
 */
export function parseTranscript(text: string): Turn[] {
  const turns: Turn[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const match = /^([A-Za-z_]{2,20}):\s*(.*)$/.exec(line);
    const speaker = match ? SPEAKERS[match[1].toLowerCase()] : undefined;
    if (match && speaker) {
      const last = turns[turns.length - 1];
      if (last && last.speaker === speaker) last.text = `${last.text}\n${match[2]}`;
      else turns.push({ speaker, text: match[2] });
    } else if (turns.length) {
      turns[turns.length - 1].text += `\n${line}`;
    } else {
      turns.push({ speaker: 'system', text: line });
    }
  }
  return turns;
}

export const SPEAKER_LABEL: Record<Speaker, string> = {
  customer: 'Customer',
  ai: 'AI agent',
  agent: 'Agent',
  system: 'System',
};

/** "4:05" from start/end; null while live or unknown. */
export function durationSeconds(row: Pick<Conversation, 'started_at' | 'ended_at'>): number | null {
  if (!row.started_at || !row.ended_at) return null;
  const seconds = (Date.parse(row.ended_at) - Date.parse(row.started_at)) / 1000;
  return Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds) : null;
}

/** "02:15" from a timeline item's offset. */
export function offsetLabel(ms: number | null | undefined): string {
  if (ms == null || ms < 0) return '';
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const VIEWS: { value: ConversationView; label: string }[] = [
  { value: 'mine', label: 'Mine' },
  { value: 'all', label: 'All' },
  { value: 'escalated', label: 'Escalated' },
  { value: 'simulations', label: 'Tests' },
];

/** Agents start on Mine (MOB-SCR-40); everyone else on All. */
export function defaultView(persona: string): ConversationView {
  return persona === 'agent' ? 'mine' : 'all';
}

export function activeFilterCount(filters: ConversationFilters): number {
  return (filters.channel ? 1 : 0) + (filters.status ? 1 : 0);
}
