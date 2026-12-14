/**
 * Where Ask Kora opens records in the app: the `open_record` tool and the rows and cards of an answer
 * (ASK-UI-22). The conversation stays where it was.
 */
import type { Href } from 'expo-router';

import type { RecordType } from './catalog/schema';

export const RECORD_ROUTES: Record<RecordType, string> = {
  interaction: '/conversations',
  customer: '/customers',
  agent: '/floor/agents',
  queue: '/floor/queues',
  campaign: '/campaigns',
  voice_agent: '/agents',
};

export function recordHref(type: RecordType, id: string): Href {
  return `${RECORD_ROUTES[type]}/${encodeURIComponent(id)}` as Href;
}

/** The Conversations tab on one saved view. */
export function conversationsHref(view: 'all' | 'escalated' = 'all'): Href {
  return `/conversations?view=${view}` as Href;
}
