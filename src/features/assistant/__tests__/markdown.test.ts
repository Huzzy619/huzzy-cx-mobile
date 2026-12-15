import { closeOpenMarks, parseMarkdown, spans } from '../markdown';

describe('answer markdown', () => {
  it('reads bold, italic, code and links inside a line', () => {
    expect(spans('**Greeting** then *soft* `id` [Reports](https://kora.cx/r)')).toEqual([
      { text: 'Greeting', bold: true },
      { text: ' then ' },
      { text: 'soft', italic: true },
      { text: ' ' },
      { text: 'id', code: true },
      { text: ' ' },
      { text: 'Reports', href: 'https://kora.cx/r' },
    ]);
  });

  it('reads headings, bullets and numbered lists', () => {
    const blocks = parseMarkdown('## Plan\nIntro line\n\n- one\n* two\n\n1. first\n2. second');
    expect(blocks.map((block) => block.kind)).toEqual(['heading', 'paragraph', 'bullets', 'numbers']);
    expect(blocks[2]).toMatchObject({ items: [[{ text: 'one' }], [{ text: 'two' }]] });
    expect(blocks[3]).toMatchObject({ start: 1, items: [[{ text: 'first' }], [{ text: 'second' }]] });
  });

  it('holds back an opened bold mark while the answer streams', () => {
    expect(closeOpenMarks('Done **Greet')).toBe('Done Greet');
    expect(closeOpenMarks('**Done**')).toBe('**Done**');
  });
});
