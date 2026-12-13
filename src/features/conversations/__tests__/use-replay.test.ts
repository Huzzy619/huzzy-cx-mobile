import { renderHook } from '@testing-library/react-native';

import { useReplay } from '../use-replay';

const mockRefetch: Record<string, jest.Mock> = {};
const mockQuery = (name: string) => ({ refetch: (mockRefetch[name] = jest.fn()) });

jest.mock('../api', () => ({
  useConversation: () => mockQuery('conversation'),
  useTimeline: () => mockQuery('timeline'),
  useTranscripts: () => mockQuery('transcripts'),
  useRecordings: () => mockQuery('recordings'),
  useSummary: () => mockQuery('summary'),
  useQuality: () => mockQuery('quality'),
  useTools: () => mockQuery('tools'),
}));

it('pull to refresh reloads everything on the replay', async () => {
  const { result } = await renderHook(() => useReplay('i1'));
  result.current.refresh();
  expect(Object.keys(mockRefetch)).toHaveLength(7);
  for (const [name, refetch] of Object.entries(mockRefetch))
    expect([name, refetch.mock.calls.length]).toEqual([name, 1]);
});
