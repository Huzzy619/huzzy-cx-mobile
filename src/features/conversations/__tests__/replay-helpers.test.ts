import { durationSeconds, type ToolCall, type Transcript } from '../api';
import {
  groupEntries,
  hasResult,
  secondsIntoCall,
  toolLabel,
  toolsOldestFirst,
  toolStatus,
  valueKind,
} from '../tool-calls';
import { activeTurnIndex, searchTurns, splitByMatch, turnsFromTranscripts } from '../transcript';
import { modelUsageRows } from '../usage';
import { waveformBars } from '../waveform';

const transcript = (over: Partial<Transcript>): Transcript =>
  ({ id: 't1', format: 'text', status: 'ready', word_count: 0, text: '', turns: [], ...over }) as Transcript;

describe('turnsFromTranscripts', () => {
  it('uses structured turns with their time and cut-off flag', () => {
    const turns = turnsFromTranscripts([
      transcript({
        text: 'assistant: ignored',
        turns: [
          { role: 'assistant', text: 'Hello', at_seconds: 2.1, interrupted: false },
          { role: 'user', text: 'Hi', at_seconds: null, interrupted: true },
        ],
      }),
    ]);
    expect(turns).toEqual([
      { speaker: 'ai', text: 'Hello', atSeconds: 2.1, interrupted: false },
      { speaker: 'customer', text: 'Hi', atSeconds: null, interrupted: true },
    ]);
  });

  it('falls back to parsing role lines when there are no turns', () => {
    expect(turnsFromTranscripts([transcript({ text: 'user: Hi\nassistant: Hello' })])).toEqual([
      { speaker: 'customer', text: 'Hi' },
      { speaker: 'ai', text: 'Hello' },
    ]);
    expect(turnsFromTranscripts([])).toEqual([]);
  });
});

describe('activeTurnIndex', () => {
  const turns = [
    { speaker: 'ai' as const, text: 'a', atSeconds: 2 },
    { speaker: 'customer' as const, text: 'b', atSeconds: null },
    { speaker: 'ai' as const, text: 'c', atSeconds: 10 },
  ];

  it('is the last turn that started by now, skipping untimed turns', () => {
    expect(activeTurnIndex(turns, 0)).toBe(-1);
    expect(activeTurnIndex(turns, 1)).toBe(-1);
    expect(activeTurnIndex(turns, 5)).toBe(0);
    expect(activeTurnIndex(turns, 10)).toBe(2);
  });
});

describe('transcript search', () => {
  const turns = [
    { speaker: 'ai' as const, text: 'Your balance is ready' },
    { speaker: 'customer' as const, text: 'My number is 08012345678' },
  ];

  it('keeps each turn’s original index and ignores case', () => {
    expect(searchTurns(turns, ' BALANCE ')).toEqual([{ turn: turns[0], index: 0 }]);
    expect(searchTurns(turns, '')).toHaveLength(2);
  });

  it('never matches masked digits', () => {
    expect(searchTurns(turns, '80123')).toEqual([]);
  });

  it('splits text around matches, treating the query literally', () => {
    expect(splitByMatch('Fee is 1.5% (one point five)', '1.5%')).toEqual([
      { text: 'Fee is ', match: false },
      { text: '1.5%', match: true },
      { text: ' (one point five)', match: false },
    ]);
    expect(splitByMatch('abc', ' ')).toEqual([{ text: 'abc', match: false }]);
  });
});

describe('modelUsageRows', () => {
  it('names each model’s job and provider', () => {
    expect(
      modelUsageRows({
        model_usage: [
          { model: 'gpt-6.2-sol', provider: 'api.openai.com' },
          { model: 'sonic-3.6', provider: 'Cartesia' },
          { model: 'nova-3', provider: 'Deepgram' },
          { model: 'mystery' },
        ],
      }),
    ).toEqual([
      { role: 'llm', model: 'gpt-6.2-sol', provider: 'OpenAI', detail: '' },
      { role: 'tts', model: 'sonic-3.6', provider: 'Cartesia', detail: '' },
      { role: 'stt', model: 'nova-3', provider: 'Deepgram', detail: '' },
      { role: 'other', model: 'mystery', provider: '', detail: '' },
    ]);
  });

  it('prefers the row type and puts counts in words', () => {
    const [row] = modelUsageRows({
      model_usage: [{ type: 'tts_usage', model: 'm', provider: 'x', characters_count: 1200, audio_duration: 41.6 }],
    });
    expect(row.role).toBe('tts');
    expect(row.detail).toBe('1,200 characters · 42s audio');
    expect(modelUsageRows({ model_usage: [{ type: 'llm_usage', input_tokens: 10, output_tokens: 2 }] })[0].detail).toBe(
      '10 in · 2 out tokens',
    );
  });

  it('is empty without usage', () => {
    expect(modelUsageRows(null)).toEqual([]);
    expect(modelUsageRows({ model_usage: 'nope' })).toEqual([]);
  });
});

describe('tool calls', () => {
  it('labels names in plain words', () => {
    expect(toolLabel('getTransaction')).toBe('Get transaction');
    expect(toolLabel('search_approved_knowledge')).toBe('Search approved knowledge');
  });

  it('maps status to words and tone, unknown as running', () => {
    expect(toolStatus('succeeded')).toEqual({ label: 'Done', tone: 'verified' });
    expect(toolStatus('failed').label).toBe('Failed');
    expect(toolStatus('').label).toBe('Running');
    expect(toolStatus('weird').label).toBe('Running');
  });

  it('opens only results with content', () => {
    expect(hasResult({ status: 'ended' })).toBe(true);
    expect(hasResult('ok')).toBe(true);
    expect(hasResult({})).toBe(false);
    expect(hasResult([])).toBe(false);
    expect(hasResult('')).toBe(false);
    expect(hasResult(null)).toBe(false);
  });

  it('lists oldest first without changing the input', () => {
    const tools = [
      { id: 'b', created_at: '2026-12-12T04:26:11Z' },
      { id: 'a', created_at: '2026-12-12T04:24:00Z' },
    ] as ToolCall[];
    expect(toolsOldestFirst(tools).map((t) => t.id)).toEqual(['a', 'b']);
    expect(tools[0].id).toBe('b');
  });

  it('times a call from the conversation start', () => {
    expect(secondsIntoCall('2026-12-12T04:24:03.880Z', '2026-12-12T04:23:53.880Z')).toBe(10);
    expect(secondsIntoCall('2026-12-12T04:23:50Z', '2026-12-12T04:23:53Z')).toBe(0);
    expect(secondsIntoCall(undefined, '2026-12-12T04:23:53Z')).toBeNull();
  });

  it('breaks results into labelled fields', () => {
    expect(groupEntries({ account_number: '1', isActive: true })).toEqual([
      ['Account number', '1'],
      ['Is active', true],
    ]);
    expect(groupEntries(['x', 'y'])).toEqual([
      ['#1', 'x'],
      ['#2', 'y'],
    ]);
    expect([null, true, 3, 'a', {}, []].map(valueKind)).toEqual([
      'empty',
      'boolean',
      'number',
      'text',
      'group',
      'group',
    ]);
  });
});

describe('recording', () => {
  it('waveform is the same for the same recording and stays in range', () => {
    const bars = waveformBars('454ed577', 48);
    expect(bars).toHaveLength(48);
    expect(waveformBars('454ed577', 48)).toEqual(bars);
    expect(waveformBars('other', 48)).not.toEqual(bars);
    expect(Math.min(...bars)).toBeGreaterThanOrEqual(0.2);
    expect(Math.max(...bars)).toBeLessThanOrEqual(1);
  });

  it('duration works with the API’s millisecond timestamps', () => {
    expect(durationSeconds({ started_at: '2026-12-12T04:23:53.880Z', ended_at: '2026-12-12T04:26:11.122Z' })).toBe(137);
  });
});
