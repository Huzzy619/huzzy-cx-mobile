/**
 * Dictated words by segment, so a later, corrected guess replaces its earlier one, joined onto what was
 * already in the composer (ASK-UX-15).
 */
export class TranscriptBuffer {
  private segments = new Map<string, string>();

  constructor(private readonly base: string) {}

  set(segmentId: string, text: string) {
    this.segments.set(segmentId, text.trim());
  }

  text(): string {
    return joinWithSpace(this.base, [...this.segments.values()].filter(Boolean).join(' '));
  }
}

export function joinWithSpace(typed: string, spoken: string): string {
  if (!spoken) return typed;
  if (!typed || /\s$/.test(typed)) return typed + spoken;
  return `${typed} ${spoken}`;
}
