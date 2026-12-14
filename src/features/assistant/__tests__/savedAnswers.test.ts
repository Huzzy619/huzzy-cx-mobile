import { answersWithSurfaces } from '../answers';
import { surfaceMessage } from '../savedAnswers';

jest.mock('@/api', () => ({ api: {}, unwrap: jest.fn() }));
jest.mock('@/lib/query/client', () => ({ queryClient: { invalidateQueries: jest.fn() } }));

describe('saved answers (AK09)', () => {
  it('offers Save only for answers whose turn showed a surface', () => {
    const messages = [
      { id: 'q1', role: 'user', content: 'Balance?' },
      { id: 'genui:s1', role: 'activity' },
      { id: 'a1', role: 'assistant', content: 'Here it is.' },
      { id: 'q2', role: 'user', content: 'Thanks' },
      { id: 'a2', role: 'assistant', content: 'You are welcome.' },
    ];

    expect([...answersWithSurfaces(messages)]).toEqual(['a1']);
  });

  it('draws a saved surface as the activity message the chat renderer takes', () => {
    const operations = [{ createSurface: { surfaceId: 's9', catalogId: 'cat' } }];

    const message = surfaceMessage(operations);

    expect(message).toMatchObject({
      id: 'genui:s9',
      role: 'activity',
      activityType: 'generative-ui-surface',
      content: { surfaceId: 's9', target: 'chat', catalogId: 'cat', operations, status: 'ready' },
    });
  });
});
