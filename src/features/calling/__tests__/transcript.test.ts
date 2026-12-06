import { applySegment, MAX_LINES, speakerOf, type TranscriptLine } from '../transcript';

const line = (id: string, text: string, final = true): TranscriptLine => ({ id, speaker: 'customer', text, final });

describe('live transcript', () => {
  it('replaces interim text with the final text of the same segment', () => {
    const lines = applySegment([line('s1', 'Hel', false)], line('s1', 'Hello'));
    expect(lines).toEqual([line('s1', 'Hello')]);
  });

  it('never lets a late interim undo final text', () => {
    const lines = [line('s1', 'Hello')];
    expect(applySegment(lines, line('s1', 'Hel', false))).toBe(lines);
  });

  it('appends new segments and keeps the last ones only', () => {
    let lines: TranscriptLine[] = [];
    for (let i = 0; i < MAX_LINES + 5; i++) lines = applySegment(lines, line(`s${i}`, `line ${i}`));
    expect(lines).toHaveLength(MAX_LINES);
    expect(lines.at(-1)?.id).toBe(`s${MAX_LINES + 4}`);
  });

  it('labels the speaker from the LiveKit identity', () => {
    expect(speakerOf('softphone-a1', 'standard')).toBe('agent');
    expect(speakerOf('supervisor-u1', 'standard')).toBe('supervisor');
    expect(speakerOf('kora-agent', 'agent')).toBe('ai');
    expect(speakerOf('sip_+234', 'sip')).toBe('customer');
  });
});
