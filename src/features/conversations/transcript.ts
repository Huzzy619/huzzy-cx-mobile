import { maskPII } from '@/core/pii';

import { parseTranscript, SPEAKERS, type Transcript, type TranscriptTurn, type Turn } from './api';

/** A turn with its place in the full transcript, so filtering keeps the playing-turn highlight right. */
export type IndexedTurn = { turn: Turn; index: number };

/** One piece of a turn's text; `match` pieces are drawn highlighted. */
export type TextPiece = { text: string; match: boolean };

function fromApiTurn(turn: TranscriptTurn): Turn {
  return {
    speaker: SPEAKERS[turn.role] ?? 'system',
    text: turn.text,
    atSeconds: turn.at_seconds ?? null,
    interrupted: turn.interrupted,
  };
}

/**
 * Structured turns (role, time, cut off) when the API has them; older transcripts only have
 * `role: text` lines, so those are parsed instead.
 */
export function turnsFromTranscripts(items: Transcript[]): Turn[] {
  const structured = items.flatMap((item) => item.turns ?? []);
  if (structured.length > 0) return structured.map(fromApiTurn);
  const text = items
    .map((item) => item.text)
    .filter(Boolean)
    .join('\n');
  return parseTranscript(text);
}

/** The last turn that started at or before `seconds`: the one being heard. -1 before playback. */
export function activeTurnIndex(turns: Turn[], seconds: number): number {
  if (seconds <= 0) return -1;
  let active = -1;
  turns.forEach((turn, index) => {
    if (turn.atSeconds != null && turn.atSeconds <= seconds) active = index;
  });
  return active;
}

/** Turns whose (masked) text contains the query; all turns when the query is blank. */
export function searchTurns(turns: Turn[], query: string): IndexedTurn[] {
  const needle = query.trim().toLowerCase();
  const all = turns.map((turn, index) => ({ turn, index }));
  if (!needle) return all;
  return all.filter(({ turn }) => maskPII(turn.text).toLowerCase().includes(needle));
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Splits text around each case-insensitive match of the query, for highlighting. */
export function splitByMatch(text: string, query: string): TextPiece[] {
  const needle = query.trim();
  if (!needle) return [{ text, match: false }];
  return text
    .split(new RegExp(`(${escapeRegExp(needle)})`, 'gi'))
    .filter((piece) => piece !== '')
    .map((piece) => ({ text: piece, match: piece.toLowerCase() === needle.toLowerCase() }));
}
