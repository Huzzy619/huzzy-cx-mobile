import { offlineCopy, OFFLINE_MESSAGES, type ThreadHistory } from '../api';

describe('offlineCopy', () => {
  it('keeps only the latest messages of a conversation on the device (ASK-MOB-50)', () => {
    const messages = Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, role: 'user', content: `${i}` }));
    const history: ThreadHistory = { messages, interrupt: null, contexts: { m29: 'Floor' }, provenance: {} };
    const saved = offlineCopy(history);
    expect(saved.messages).toHaveLength(OFFLINE_MESSAGES);
    expect(saved.messages[0]).toEqual(messages[10]);
    expect(saved.contexts).toEqual({ m29: 'Floor' });
  });
});
