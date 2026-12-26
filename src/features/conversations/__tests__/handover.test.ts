import type { TimelineItem } from '../api';
import {
  checkSeconds,
  checksOf,
  decidedByLabel,
  decisionConfidence,
  decisionLabel,
  isHandoverCheck,
  peakSignals,
  riskSignals,
  signalTone,
} from '../handover';
import { callStartMs, stepTime, stepTitle } from '../timeline';

describe('handover checks', () => {
  const single = {
    route: 'handoff',
    source: 'llm',
    signals: { route: 0.8, customer_asks_for_human: 0.9, anger: 0.4, anger_confidence: 1 },
  };

  it('recognises single and folded checks', () => {
    expect(isHandoverCheck(single)).toBe(true);
    expect(isHandoverCheck({ checks: [] })).toBe(true);
    expect(isHandoverCheck({ status: 'ok' })).toBe(false);
    expect(checksOf({ checks: [single, single] })).toHaveLength(2);
    expect(checksOf(single)).toEqual([single]);
  });

  it('risk signals leave out certainty keys and sort highest first', () => {
    expect(riskSignals(single)).toEqual([
      ['customer_asks_for_human', 0.9],
      ['anger', 0.4],
    ]);
    expect(decisionConfidence(single)).toBe(0.8);
    expect(decisionConfidence({})).toBeNull();
  });

  it('peaks take the highest score per signal', () => {
    expect(peakSignals([{ signals: { a: 0.1, b: 0.5 } }, { signals: { a: 0.7 } }])).toEqual([
      ['a', 0.7],
      ['b', 0.5],
    ]);
  });

  it('names the decision and who made it', () => {
    expect(decisionLabel([single])).toBe('Chose a person');
    expect(decisionLabel([{ ...single, outcome: 'AGENT_RESERVED' }])).toBe('Handed over to a person');
    expect(decisionLabel([{ ...single, outcome: 'OVERFLOW' }])).toBe('Chose a person, but no one was free');
    expect(decisionLabel([{ route: 'continue' }, { route: 'handoff' }])).toBe('Mixed');
    expect(decisionLabel([{ route: 'park_call' }])).toBe('Park call');
    expect(decidedByLabel([single])).toBe('Language model');
    expect(decidedByLabel([{ source: 'jev' }])).toBe('Fast classifier');
  });

  it('colours risk by threshold', () => {
    expect([0.6, 0.59, 0.3, 0.29, 0].map(signalTone)).toEqual([
      'critical',
      'degraded',
      'degraded',
      'verified',
      'verified',
    ]);
  });

  it('times a check from the call start', () => {
    const start = Date.parse('2026-12-04T10:00:00Z');
    expect(checkSeconds({ at: '2026-12-04T10:00:42Z' }, start)).toBe(42);
    expect(checkSeconds({}, start)).toBeNull();
    expect(checkSeconds({ at: '2026-12-04T10:00:42Z' }, null)).toBeNull();
  });
});

describe('timeline step labels', () => {
  const step = (over: Partial<TimelineItem>) =>
    ({ kind: 'event', at: null, at_ms: null, text: '', provenance: 'system', payload: {}, ...over }) as TimelineItem;

  it('titles tools in plain words and capitalises sentences', () => {
    expect(stepTitle(step({ kind: 'tool', text: 'verify_caller_identity' }))).toBe('Verify caller identity');
    expect(stepTitle(step({ text: 'answered by Ada' }))).toBe('Answered by Ada');
  });

  it('untimed handover checks say so; others show their offset', () => {
    const folded = { checks: [{ route: 'continue', signals: {} }] };
    expect(stepTime(step({ kind: 'ai', at_ms: 0, payload: folded }))).toBe('Time not recorded');
    expect(stepTime(step({ kind: 'ai', at_ms: 0, payload: { checks: [{ route: 'continue', at: 'x' }] } }))).toBe(
      '00:00',
    );
    expect(stepTime(step({ kind: 'tool', at_ms: 34_593 }))).toBe('00:34');
  });

  it('works back to the call start', () => {
    expect(callStartMs(step({ at: '2026-12-04T10:00:10Z', at_ms: 10_000 }))).toBe(Date.parse('2026-12-04T10:00:00Z'));
    expect(callStartMs(step({ at: null, at_ms: 5 }))).toBeNull();
  });
});
