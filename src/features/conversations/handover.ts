/**
 * Handover checks on the timeline. One runs after each caller turn: a model scores risk signals
 * (such as "caller asks for a human") and decides whether the AI keeps the call. Back-to-back
 * "stayed with the AI" checks arrive folded into one item as `{checks: [...]}`.
 * Same meaning as web's huzzy-cx/src/components/replay/handover-check.tsx.
 */
import type { Tone } from '@/theme';

import { plainWords } from './plain-words';

export type HandoverCheck = {
  route?: string;
  /** What a "handoff" decision led to, once the queue was asked for a person. */
  outcome?: string;
  source?: string;
  /** When the check ran; older calls didn't record it. */
  at?: string;
  signals?: Record<string, number>;
};

/** A signal key with its score from 0 to 1. */
export type Signal = [key: string, score: number];

const DECISION: Record<string, string> = {
  continue: 'Stayed with the AI agent',
  handoff: 'Chose a person',
};

const HANDOFF_OUTCOME: Record<string, string> = {
  AGENT_RESERVED: 'Handed over to a person',
  OVERFLOW: 'Chose a person, but no one was free',
};

function decisionText(check: HandoverCheck): string {
  const route = check.route ?? 'unknown';
  if (route === 'handoff' && check.outcome) return HANDOFF_OUTCOME[check.outcome] ?? DECISION.handoff;
  return DECISION[route] ?? plainWords(route);
}

const DECIDED_BY: Record<string, string> = {
  jev: 'Fast classifier',
  llm: 'Language model',
  rule: 'Rule',
};

// "route" is the classifier's confidence in its own decision, and "<signal>_confidence" how sure
// it is about that signal: certainty, not risk, so neither is drawn as a risk bar.
const CONFIDENCE_KEY = 'route';
const CONFIDENCE_SUFFIX = '_confidence';

// Highest threshold first: the first one a score reaches picks its colour.
const SIGNAL_TONES: [threshold: number, tone: Tone][] = [
  [0.6, 'critical'],
  [0.3, 'degraded'],
  [0, 'verified'],
];

export function isHandoverCheck(payload: Record<string, unknown>): boolean {
  return (
    Array.isArray(payload.checks) ||
    (typeof payload.route === 'string' && typeof payload.signals === 'object' && payload.signals !== null)
  );
}

/** Every check in the item: the folded list, or the item itself. */
export function checksOf(payload: Record<string, unknown>): HandoverCheck[] {
  return (Array.isArray(payload.checks) ? payload.checks : [payload]) as HandoverCheck[];
}

function byScoreDescending(a: Signal, b: Signal): number {
  return b[1] - a[1];
}

/** The check's risk signals, highest first. */
export function riskSignals(check: HandoverCheck): Signal[] {
  return Object.entries(check.signals ?? {})
    .filter(
      (entry): entry is Signal =>
        entry[0] !== CONFIDENCE_KEY && !entry[0].endsWith(CONFIDENCE_SUFFIX) && typeof entry[1] === 'number',
    )
    .sort(byScoreDescending);
}

/** The highest score each signal reached across several checks, highest first. */
export function peakSignals(checks: HandoverCheck[]): Signal[] {
  const peaks = new Map<string, number>();
  for (const check of checks) {
    for (const [key, score] of riskSignals(check)) peaks.set(key, Math.max(peaks.get(key) ?? 0, score));
  }
  return [...peaks.entries()].sort(byScoreDescending);
}

export function signalTone(score: number): Tone {
  return SIGNAL_TONES.find(([threshold]) => score >= threshold)?.[1] ?? 'verified';
}

/** "Stayed with the AI agent", or "Mixed" when the checks disagree. */
export function decisionLabel(checks: HandoverCheck[]): string {
  const decisions = new Set(checks.map(decisionText));
  return decisions.size === 1 ? [...decisions][0] : 'Mixed';
}

export function decidedByLabel(checks: HandoverCheck[]): string {
  const source = checks[0]?.source ?? 'unknown';
  return DECIDED_BY[source] ?? plainWords(source);
}

/** The classifier's confidence in a single check's decision, 0–1; null when not reported. */
export function decisionConfidence(check: HandoverCheck): number | null {
  const value = check.signals?.[CONFIDENCE_KEY];
  return typeof value === 'number' ? value : null;
}

export function checksTimed(checks: HandoverCheck[]): boolean {
  return checks.some((check) => Boolean(check.at));
}

/** Seconds from the call's start to the check; null when either is unknown. */
export function checkSeconds(check: HandoverCheck, callStartMs: number | null): number | null {
  if (callStartMs == null || !check.at) return null;
  const ms = Date.parse(check.at) - callStartMs;
  return Number.isFinite(ms) ? Math.max(0, ms / 1000) : null;
}

export function percent(score: number): string {
  return `${Math.round(score * 100)}%`;
}
