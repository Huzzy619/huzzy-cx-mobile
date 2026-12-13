import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Outgoing } from '../components/Composer';
import { ThreadScreen } from '../screens/ThreadScreen';

const mockSend = jest.fn(async (_vars: Record<string, unknown>) => ({ message_id: 'm1', status: 'failed' }));
let mockUploads = 0;
const mockUpload = jest.fn(async () => ({ upload_id: `up-${++mockUploads}` }));
const mockClearDraft = jest.fn(async () => undefined);
let mockMessages: object[] = [];
let mockOutgoing: Outgoing;

jest.mock('../api', () => ({
  sendMessage: (vars: Record<string, unknown>) => mockSend(vars),
  uploadAttachment: () => mockUpload(),
  useThread: () => ({ data: { messages: mockMessages, messaging: true, templates: [] }, refetch: jest.fn() }),
}));
jest.mock('@/features/conversations', () => ({ useConversation: () => ({ data: undefined }) }));
jest.mock('../drafts', () => ({
  useDraft: () => ({ value: 'half-typed reply', update: jest.fn(), clear: mockClearDraft }),
}));
// Stands in for the composer: one button that sends whatever the test set up.
jest.mock('../components/Composer', () => {
  const { Pressable } = jest.requireActual('react-native');
  return {
    Composer: ({ onSend }: { onSend: (outgoing: Outgoing) => void }) => (
      <Pressable testID="compose" onPress={() => onSend(mockOutgoing)} />
    ),
  };
});
jest.mock('../components/MessageBubble', () => {
  const { Pressable } = jest.requireActual('react-native');
  return {
    MessageBubble: ({ message, onRetry }: { message: { id: string }; onRetry: (m: object) => void }) => (
      <Pressable testID={`retry-${message.id}`} onPress={() => onRetry(message)} />
    ),
  };
});
jest.mock('../components/TransferSheet', () => ({ TransferSheet: () => null }));
jest.mock('@shopify/flash-list', () => {
  const { View } = jest.requireActual('react-native');
  return {
    FlashList: ({
      data,
      renderItem,
    }: {
      data: { id: string }[];
      renderItem: (i: { item: object }) => React.ReactNode;
    }) => data.map((item) => <View key={item.id}>{renderItem({ item })}</View>),
  };
});
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({}) }));
jest.mock('expo-crypto', () => {
  let n = 0;
  return { randomUUID: () => `uuid-${++n}` };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0 }) }));
jest.mock('@/lib/privacy', () => ({ usePrivateScreen: jest.fn() }));

const file = { uri: 'file:///p.jpg', name: 'p.jpg', mimeType: 'image/jpeg' };
/** The server's copy of a send the provider refused: no file, no template name. */
const failed = { id: 'm1', body: '', direction: 'outbound', status: 'failed', attachments: [] };
const press = (testID: string) => act(async () => void fireEvent.press(screen.getByTestId(testID)));

beforeEach(() => {
  mockMessages = [];
  mockUploads = 0;
  jest.clearAllMocks();
});

async function sendThenFail(outgoing: Outgoing) {
  mockOutgoing = outgoing;
  const view = await render(<ThreadScreen interactionId="i1" />);
  await press('compose');
  mockMessages = [failed];
  await view.rerender(<ThreadScreen interactionId="i1" />);
  mockClearDraft.mockClear();
}

it('retrying a failed attachment sends the file again, as a new message', async () => {
  await sendThenFail({ body: 'Here', file });
  await press('retry-m1');
  expect(mockUpload).toHaveBeenCalledTimes(2);
  const [[first], [second]] = mockSend.mock.calls;
  expect(second).toMatchObject({ body: 'Here', uploadId: 'up-2' });
  expect(second.localId).not.toBe(first.localId);
});

it('retrying a failed template sends the template again', async () => {
  await sendThenFail({ body: '', templateName: 'order_update' });
  await press('retry-m1');
  expect(mockSend.mock.calls[1][0]).toMatchObject({ templateName: 'order_update' });
});

it('retrying keeps the reply being typed', async () => {
  await sendThenFail({ body: 'Hi' });
  await press('retry-m1');
  expect(mockClearDraft).not.toHaveBeenCalled();
});

it('tapping Retry twice sends once, and a failed retry reuses its key', async () => {
  await sendThenFail({ body: 'Hi' });
  let fail!: (error: Error) => void;
  mockSend.mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = reject)));
  await press('retry-m1');
  await press('retry-m1');
  expect(mockSend).toHaveBeenCalledTimes(2);
  await act(async () => fail(new Error('offline')));
  await press('retry-m1');
  // The same vars object is what idempotencyHeaders keys on.
  expect(mockSend.mock.calls[2][0]).toBe(mockSend.mock.calls[1][0]);
});
