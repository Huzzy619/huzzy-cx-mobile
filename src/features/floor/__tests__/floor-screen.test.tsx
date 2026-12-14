import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Floor } from '../api';
import { FloorScreen } from '../screens/FloorScreen';

let mockFloor: Floor;
jest.mock('../api', () => ({ useFloor: () => ({ data: mockFloor }) }));
jest.mock('@/ui', () => {
  const { View, Text, Pressable } = jest.requireActual('react-native');
  const Box = ({ children }: { children?: React.ReactNode }) => <View>{children}</View>;
  return {
    Screen: ({ query, children }: { query: { data: unknown }; children: (data: unknown) => React.ReactNode }) =>
      children(query.data),
    Text,
    Section: Box,
    Sheet: () => null,
    MetricTile: () => null,
    EmptyState: () => null,
    TwoPane: () => null,
    useSizeClass: () => 'compact',
    ListRow: ({ onPress, testID }: { onPress: () => void; testID: string }) => (
      <Pressable onPress={onPress} testID={testID} />
    ),
    SegmentedControl: ({ onChange }: { onChange: (tab: string) => void }) => (
      <Pressable onPress={() => onChange('live')} testID="tab-live" />
    ),
  };
});
// The sheet is only asked which row it was given.
jest.mock('../components/LiveSheet', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    LiveSheet: ({ row }: { row: { handled_by: string } | null }) =>
      row ? <Text testID="sheet-row">{row.handled_by}</Text> : null,
  };
});
jest.mock('@/lib/realtime', () => ({ useRealtimeState: () => true }));
jest.mock('@/lib/widgets', () => ({ setWidgetQueue: jest.fn() }));
jest.mock('@/features/assistant', () => ({
  ASK_ABOUT_LABEL: 'Ask Kora about this',
  useAskAbout: () => jest.fn(),
  usePageContext: jest.fn(),
}));

const row = { interaction_id: 'i1', channel: 'voice', handled_by: 'ai', queue: 'Q', customer: 'Ada' };
const floorWith = (live: unknown[]): Floor =>
  ({
    kpis: {
      waiting: 0,
      oldest_wait_seconds: null,
      service_level: null,
      abandoned_today: 0,
      ai_live: 1,
      people_live: 0,
    },
    queues: [],
    people: [],
    live,
    generated_at: '2026-12-13T10:00:00Z',
  }) as unknown as Floor;

it('the open conversation sheet follows the live floor, and closes when it ends', async () => {
  mockFloor = floorWith([row]);
  const { rerender } = await render(<FloorScreen />);
  await act(async () => fireEvent.press(screen.getByTestId('tab-live')));
  await act(async () => fireEvent.press(screen.getByTestId('live-i1')));
  expect(screen.getByTestId('sheet-row').props.children).toBe('ai');

  mockFloor = floorWith([{ ...row, handled_by: 'person' }]);
  await rerender(<FloorScreen />);
  expect(screen.getByTestId('sheet-row').props.children).toBe('person');

  mockFloor = floorWith([]);
  await rerender(<FloorScreen />);
  expect(screen.queryByTestId('sheet-row')).toBeNull();
});
