import { SentenceSplitter } from '../voice/sentenceSplitter';
import { speechText } from '../voice/speechText';
import { TurnGate } from '../voice/turnGate';
import { deriveVoiceState } from '../voice/voiceState';

describe('Ask Kora voice mode (AK16)', () => {
  it('turns a written answer into plain speech', () => {
    const spoken = speechText(
      [
        '## Escalations',
        'There were **12** escalated calls today [1].',
        '- Billing: 7',
        '| Queue | Count |',
        'See [the report](https://example.com/r).',
      ].join('\n'),
    );
    expect(spoken).not.toMatch(/[*|#]|http|\[1\]/);
    expect(spoken).toContain('There were 12 escalated calls today.');
    expect(spoken).toContain('See the report.');
  });

  it('cuts sentences at full stops but not inside numbers', () => {
    const splitter = new SentenceSplitter();
    expect(splitter.push('Average wait was 3.5 minutes. Fu')).toEqual(['Average wait was 3.5 minutes.']);
    expect(splitter.push('ll stop here! And a rest')).toEqual(['Full stop here!']);
    expect(splitter.flush()).toEqual(['And a rest']);
  });

  it('derives what the visualizer shows', () => {
    const base = { connected: true, muted: false, running: false, agentSpeaking: false };
    expect(deriveVoiceState({ ...base, connected: false })).toBe('connecting');
    expect(deriveVoiceState(base)).toBe('listening');
    expect(deriveVoiceState({ ...base, running: true })).toBe('thinking');
    expect(deriveVoiceState({ ...base, running: true, agentSpeaking: true })).toBe('speaking');
    expect(deriveVoiceState({ ...base, muted: true })).toBe('muted');
  });

  it('stops a running answer for a new turn, then sends only the newest', () => {
    const sent: string[] = [];
    let stops = 0;
    let running = true;
    const gate = new TurnGate(
      (turn) => sent.push(turn.text),
      () => (stops += 1),
      () => running,
    );
    gate.arrive({ turnId: '1', text: 'how many calls' });
    gate.arrive({ turnId: '2', text: 'no, escalated calls' });
    expect(stops).toBe(2);
    expect(sent).toEqual([]);
    running = false;
    gate.runEnded();
    expect(sent).toEqual(['no, escalated calls']);
  });
});
