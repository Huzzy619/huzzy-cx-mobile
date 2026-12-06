import { isPersistable, qk } from '@/api/query-keys';

import {
  activeFilterCount,
  DEFAULT_FILTERS,
  defaultView,
  durationSeconds,
  listQuery,
  nextPage,
  offsetLabel,
  parseTranscript,
  rowsOf,
  type Conversation,
  type ConversationPage,
} from '../api';

const row = (id: string) => ({ id }) as Conversation;
const page = (ids: string[], n: number, count: number): ConversationPage => ({
  items: ids.map(row),
  page: n,
  page_size: 2,
  count,
});

describe('listQuery', () => {
  it('leaves out defaults so the cache key stays stable', () => {
    expect(listQuery(DEFAULT_FILTERS, 1)).toEqual({ page: 1, page_size: 30 });
  });

  it('sends view, trimmed search, filters and customer', () => {
    expect(listQuery({ view: 'mine', q: '  ada ', channel: 'voice', status: 'ended', customerId: 'c1' }, 2)).toEqual({
      page: 2,
      page_size: 30,
      view: 'mine',
      q: 'ada',
      channel: 'voice',
      status: 'ended',
      customer_id: 'c1',
    });
  });

  it('counts only sheet filters', () => {
    expect(activeFilterCount({ ...DEFAULT_FILTERS, q: 'x', channel: 'voice' })).toBe(1);
  });
});

describe('paging', () => {
  it('asks for the next page until count is reached', () => {
    expect(nextPage(page(['a', 'b'], 1, 3))).toBe(2);
    expect(nextPage(page(['c'], 2, 3))).toBeUndefined();
  });

  it('drops rows repeated when a new conversation shifts the pages', () => {
    expect(rowsOf([page(['a', 'b'], 1, 4), page(['b', 'c'], 2, 4)]).map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(rowsOf(undefined)).toEqual([]);
  });
});

describe('parseTranscript', () => {
  it('maps roles to speakers and joins consecutive lines', () => {
    expect(
      parseTranscript('user: Hi\nassistant: Hello\nassistant: How can I help?\nuser: My card\nwas blocked'),
    ).toEqual([
      { speaker: 'customer', text: 'Hi' },
      { speaker: 'ai', text: 'Hello\nHow can I help?' },
      { speaker: 'customer', text: 'My card\nwas blocked' },
    ]);
  });

  it('keeps text with colons and unknown roles inside the turn', () => {
    expect(parseTranscript('agent: Ref: 1234\nnote: later')).toEqual([
      { speaker: 'agent', text: 'Ref: 1234\nnote: later' },
    ]);
  });

  it('treats leading unlabelled text as system and ignores blanks', () => {
    expect(parseTranscript('\n  Call connected \n\n')).toEqual([{ speaker: 'system', text: 'Call connected' }]);
    expect(parseTranscript('')).toEqual([]);
  });
});

describe('time helpers', () => {
  it('duration needs both ends', () => {
    expect(durationSeconds({ started_at: '2026-12-01T10:00:00Z', ended_at: '2026-12-01T10:04:05Z' })).toBe(245);
    expect(durationSeconds({ started_at: '2026-12-01T10:00:00Z', ended_at: null })).toBeNull();
    expect(durationSeconds({ started_at: '2026-12-01T10:00:05Z', ended_at: '2026-12-01T10:00:00Z' })).toBeNull();
  });

  it('formats offsets as mm:ss', () => {
    expect(offsetLabel(135_400)).toBe('02:15');
    expect(offsetLabel(null)).toBe('');
    expect(offsetLabel(-1)).toBe('');
  });
});

describe('defaults and persistence', () => {
  it('agents open on Mine', () => {
    expect(defaultView('agent')).toBe('mine');
    expect(defaultView('supervisor')).toBe('all');
  });

  it('persists lists, never replay data or customer detail', () => {
    expect(isPersistable([...qk.interactions('o'), 'list', {}])).toBe(true);
    expect(isPersistable(qk.customers('o', 'ada'))).toBe(true);
    expect(isPersistable(qk.replay('o', 'i', 'transcripts'))).toBe(false);
    expect(isPersistable(qk.customer('o', 'c'))).toBe(false);
  });
});
