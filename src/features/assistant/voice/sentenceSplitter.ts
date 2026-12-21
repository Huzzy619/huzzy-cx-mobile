/**
 * Cuts streamed text into sentences, so speech can start before the answer
 * ends (ASK-VOICE-31). A full stop only ends a sentence when whitespace
 * follows, so "3.5" and "e.g." in the middle of a number or word stay whole.
 */
const END = /[.!?]+["')\]]*(?=\s)|\n+/;

export class SentenceSplitter {
  private pending = '';

  /** Add text; returns the sentences it finished. */
  push(chunk: string): string[] {
    this.pending += chunk;
    const finished: string[] = [];
    for (;;) {
      const match = END.exec(this.pending);
      if (!match) break;
      const end = match.index + match[0].length;
      const sentence = this.pending.slice(0, end).trim();
      this.pending = this.pending.slice(end);
      if (sentence) finished.push(sentence);
    }
    return finished;
  }

  /** The unfinished rest, at the end of the answer. */
  flush(): string[] {
    const rest = this.pending.trim();
    this.pending = '';
    return rest ? [rest] : [];
  }
}
