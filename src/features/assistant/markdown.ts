/**
 * The small part of markdown Kora's answers use, read into blocks the app
 * draws with its own Text: headings, bullet and numbered lists, paragraphs,
 * and bold, italic, code and links inside a line.
 */

export type Span = { text: string; bold?: boolean; italic?: boolean; code?: boolean; href?: string };

export type Block =
  | { kind: 'heading'; spans: Span[] }
  | { kind: 'paragraph'; spans: Span[] }
  | { kind: 'bullets'; items: Span[][] }
  | { kind: 'numbers'; items: Span[][]; start: number };

const BULLET = /^\s*[-*•]\s+/;
const NUMBER = /^\s*(\d+)[.)]\s+/;
const HEADING = /^\s*#{1,6}\s+/;

/** While an answer streams, an opened "**" with no close yet is held back. */
export function closeOpenMarks(text: string): string {
  const marks = text.match(/\*\*/g)?.length ?? 0;
  if (marks % 2 === 0) return text;
  const last = text.lastIndexOf('**');
  return text.slice(0, last) + text.slice(last + 2);
}

const INLINE =
  /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|(?<![*\w])\*[^*\s][^*]*\*(?!\*)|(?<!\w)_[^_\s][^_]*_(?!\w))/g;

export function spans(text: string): Span[] {
  const out: Span[] = [];
  for (const part of text.split(INLINE)) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      out.push({ text: part.slice(2, -2), bold: true });
    } else if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      out.push({ text: part.slice(1, -1), code: true });
    } else if (part.startsWith('[')) {
      const match = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
      out.push(match ? { text: match[1], href: match[2] } : { text: part });
    } else if ((part.startsWith('*') && part.endsWith('*')) || (part.startsWith('_') && part.endsWith('_'))) {
      out.push(part.length > 2 ? { text: part.slice(1, -1), italic: true } : { text: part });
    } else {
      out.push({ text: part });
    }
  }
  return out;
}

export function parseMarkdown(text: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: 'paragraph', spans: spans(paragraph.join('\n')) });
    paragraph = [];
  };
  for (const line of text.split('\n')) {
    const last = blocks[blocks.length - 1];
    if (!line.trim()) {
      flush();
    } else if (HEADING.test(line)) {
      flush();
      blocks.push({ kind: 'heading', spans: spans(line.replace(HEADING, '')) });
    } else if (BULLET.test(line)) {
      flush();
      const item = spans(line.replace(BULLET, ''));
      if (last?.kind === 'bullets' && !paragraph.length) last.items.push(item);
      else blocks.push({ kind: 'bullets', items: [item] });
    } else if (NUMBER.test(line)) {
      flush();
      const item = spans(line.replace(NUMBER, ''));
      if (last?.kind === 'numbers') last.items.push(item);
      else blocks.push({ kind: 'numbers', items: [item], start: Number(NUMBER.exec(line)?.[1] ?? 1) });
    } else {
      paragraph.push(line.trim());
    }
  }
  flush();
  return blocks;
}
