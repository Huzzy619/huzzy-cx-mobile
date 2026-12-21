import { joinWithSpace, TranscriptBuffer } from '../voice/transcriptBuffer';

describe('dictated words (AK15)', () => {
  it('keeps what was typed and adds what is said after it', () => {
    const buffer = new TranscriptBuffer('Show me');
    buffer.set('a', 'yesterday');
    expect(buffer.text()).toBe('Show me yesterday');
  });

  it('replaces a guess with its corrected text instead of repeating it', () => {
    const buffer = new TranscriptBuffer('');
    buffer.set('a', 'missed');
    buffer.set('a', 'missed calls');
    buffer.set('b', 'today');
    expect(buffer.text()).toBe('missed calls today');
  });

  it('does not double a space or add one to an empty box', () => {
    expect(joinWithSpace('Show me ', 'calls')).toBe('Show me calls');
    expect(joinWithSpace('', 'calls')).toBe('calls');
    expect(joinWithSpace('Show me', '')).toBe('Show me');
  });
});
