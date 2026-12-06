import { fireEvent, render, screen } from '@testing-library/react-native';

import { MessageBubble, type Bubble } from '../components/MessageBubble';

const message = (over: Partial<Bubble>): Bubble => ({
  id: 'm1',
  body: 'Hello',
  direction: 'outbound',
  status: 'sent',
  created_at: null,
  attachments: [],
  error: null,
  ...over,
});

describe('MessageBubble', () => {
  it('shows the delivery state of the agent’s message', async () => {
    await render(<MessageBubble message={message({ status: 'read' })} interactionId="i1" />);
    expect(screen.getByText('Read')).toBeTruthy();
  });

  it('says why a message failed and offers Retry', async () => {
    const onRetry = jest.fn();
    const failed = message({ status: 'failed', error: 'Sandbox: this number has not joined.' });
    await render(<MessageBubble message={failed} interactionId="i1" onRetry={onRetry} />);
    expect(screen.getByText('Sandbox: this number has not joined.')).toBeTruthy();
    fireEvent.press(screen.getByText('Retry'));
    expect(onRetry).toHaveBeenCalledWith(failed);
  });

  it('masks card numbers in customer text and shows attachments', async () => {
    await render(
      <MessageBubble
        message={message({
          direction: 'inbound',
          status: 'received',
          body: 'My card is 4111 1111 1111 1111',
          attachments: [{ id: 'a1', kind: 'image', filename: '', mime_type: 'image/jpeg', size_bytes: 1200 }],
        })}
        interactionId="i1"
      />,
    );
    expect(screen.queryByText(/4111 1111 1111 1111/)).toBeNull();
    expect(screen.getByLabelText('Open Photo')).toBeTruthy();
  });
});
