import { create } from 'zustand';

/**
 * The live transcript of the call in progress (M09). LiveKit delivers it as `lk.transcription`
 * text streams: the AI agent publishes its own, and Kora's transcriber does it once a person has
 * the call. Each segment arrives as interim text, then final text, under one segment id.
 * Kept in memory only; cleared when the next call starts.
 */
export type Speaker = 'customer' | 'agent' | 'ai' | 'supervisor';

export type TranscriptLine = { id: string; speaker: Speaker; text: string; final: boolean };

export const MAX_LINES = 200;

/** Interim text is replaced by its final text; new segments go to the end. */
export function applySegment(lines: TranscriptLine[], line: TranscriptLine): TranscriptLine[] {
  const index = lines.findIndex((existing) => existing.id === line.id);
  if (index >= 0) {
    if (lines[index].final && !line.final) return lines; // a late interim never undoes final text
    const next = [...lines];
    next[index] = line;
    return next;
  }
  return [...lines, line].slice(-MAX_LINES);
}

/** Who said it, from the sender's LiveKit identity and kind. */
export function speakerOf(identity: string, kind: 'sip' | 'agent' | 'standard'): Speaker {
  if (identity.startsWith('softphone-')) return 'agent';
  if (identity.startsWith('supervisor-')) return 'supervisor';
  if (kind === 'agent') return 'ai';
  return 'customer';
}

export const SPEAKER_LABEL: Record<Speaker, string> = {
  customer: 'Customer',
  agent: 'Agent',
  ai: 'Kora AI',
  supervisor: 'Supervisor',
};

export const useTranscript = create<{ lines: TranscriptLine[] }>(() => ({ lines: [] }));

export function addTranscriptLine(line: TranscriptLine) {
  useTranscript.setState((state) => ({ lines: applySegment(state.lines, line) }));
}

export function clearTranscript() {
  useTranscript.setState({ lines: [] });
}
