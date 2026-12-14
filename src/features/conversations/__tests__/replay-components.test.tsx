import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Recording, ToolCall } from '../api';
import { AudioPlayer } from '../components/AudioPlayer';
import { ModelsUsed } from '../components/ModelsUsed';
import { ToolCallCard } from '../components/ToolCallCard';
import { TurnBubble } from '../components/TurnBubble';
import type { Playback } from '../playback';

describe('TurnBubble', () => {
  it('labels the speaker and masks numbers', async () => {
    await render(<TurnBubble turn={{ speaker: 'customer', text: 'My number is 08012345678' }} />);
    expect(screen.getByText('Customer')).toBeTruthy();
    expect(screen.queryByText(/08012345678/)).toBeNull();
  });

  it('marks AI turns and cut-off turns', async () => {
    await render(<TurnBubble turn={{ speaker: 'ai', text: 'Hello', interrupted: true }} />);
    expect(screen.getByText('AI agent')).toBeTruthy();
    expect(screen.getByText('AI')).toBeTruthy();
    expect(screen.getByText('Cut off')).toBeTruthy();
  });

  it('tapping the time plays from there', async () => {
    const onSeek = jest.fn();
    await render(<TurnBubble turn={{ speaker: 'ai', text: 'Hello', atSeconds: 75.4 }} onSeek={onSeek} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Play from 01:15' }));
    expect(onSeek).toHaveBeenCalledWith(75.4);
  });

  it('shows the time as plain text when there is nothing to play', async () => {
    await render(<TurnBubble turn={{ speaker: 'ai', text: 'Hello', atSeconds: 5 }} />);
    expect(screen.getByText('00:05')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('long-press opens the turn menu, e.g. to ask Kora about it (ASK-UX-04)', async () => {
    const onLongPress = jest.fn();
    const turn = { speaker: 'customer', text: 'Charged twice', atSeconds: 42 } as const;
    await render(<TurnBubble turn={turn} onLongPress={onLongPress} />);
    await fireEvent(screen.getByTestId('turn-bubble'), 'longPress');
    expect(onLongPress).toHaveBeenCalledWith(turn);
  });

  it('highlights the playing turn and search matches', async () => {
    await render(<TurnBubble turn={{ speaker: 'ai', text: 'Check your balance' }} active query="balance" />);
    expect(screen.getByTestId('turn-active')).toBeTruthy();
    expect(screen.getByText('balance')).toBeTruthy();
  });
});

const tool = (over: Partial<ToolCall>): ToolCall =>
  ({
    id: 'tc1',
    tool_name: 'get_account_balance',
    status: 'succeeded',
    raw_status: 'succeeded',
    error_code: '',
    result: null,
    created_at: '2026-12-12T04:24:03Z',
    ...over,
  }) as ToolCall;

describe('ToolCallCard', () => {
  it('starts collapsed and opens to readable fields', async () => {
    await render(
      <ToolCallCard
        tool={tool({ result: { available_balance: 125000, is_frozen: false, phone: '08012345678' } })}
        atSeconds={10}
      />,
    );
    expect(screen.getByText('Get account balance')).toBeTruthy();
    expect(screen.getByText('00:10')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
    expect(screen.queryByTestId('tool-call-result')).toBeNull();

    await fireEvent.press(screen.getByTestId('tool-call-toggle'));
    expect(screen.getByText('Available balance')).toBeTruthy();
    expect(screen.getByText('125,000')).toBeTruthy();
    expect(screen.getByText('no')).toBeTruthy();
    expect(screen.queryByText(/08012345678/)).toBeNull();
  });

  it('switches to masked raw JSON', async () => {
    await render(<ToolCallCard tool={tool({ result: { phone: '08012345678' } })} atSeconds={null} />);
    await fireEvent.press(screen.getByTestId('tool-call-toggle'));
    await fireEvent.press(screen.getByRole('tab', { name: 'JSON' }));
    const raw = screen.getByText(/"phone"/);
    expect(raw.props.children).toContain('5678');
    expect(raw.props.children).not.toContain('08012345678');
  });

  it('a failed call with nothing returned shows why and cannot open', async () => {
    await render(<ToolCallCard tool={tool({ status: 'failed', error_code: 'upstream_timeout' })} atSeconds={null} />);
    expect(screen.getByText('Failed')).toBeTruthy();
    expect(screen.getByText('Reason: upstream timeout')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tool-call-toggle'));
    expect(screen.queryByTestId('tool-call-result')).toBeNull();
  });
});

describe('ModelsUsed', () => {
  it('lists each model with its job', async () => {
    await render(
      <ModelsUsed
        usage={{
          model_usage: [
            { model: 'gpt-6.2-sol', provider: 'api.openai.com' },
            { model: 'nova-3', provider: 'Deepgram' },
          ],
        }}
      />,
    );
    expect(screen.getByText('Language model')).toBeTruthy();
    expect(screen.getByText('gpt-6.2-sol · OpenAI')).toBeTruthy();
    expect(screen.getByText('Transcription')).toBeTruthy();
  });

  it('renders nothing without usage', async () => {
    await render(<ModelsUsed usage={{}} />);
    expect(screen.queryByTestId('models-used')).toBeNull();
  });
});

describe('AudioPlayer', () => {
  const recording = { id: 'r1', status: 'available', storage_kind: 'object_storage' } as Recording;
  const playback = (over: Partial<Playback> = {}): Playback =>
    ({
      player: {},
      recording,
      loaded: false,
      loading: false,
      error: null,
      rate: 1,
      toggle: jest.fn(),
      playFrom: jest.fn(),
      skip: jest.fn(),
      cycleRate: jest.fn(),
      ...over,
    }) as unknown as Playback;

  it('plays, changes speed, and skips only once loaded', async () => {
    const controls = playback();
    await render(<AudioPlayer playback={controls} />);
    expect(screen.getByText('Call recording')).toBeTruthy();
    expect(screen.getByText('Length shows once it loads')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Play recording' }));
    expect(controls.toggle).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('audio-rate'));
    expect(controls.cycleRate).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('audio-forward'));
    expect(controls.skip).not.toHaveBeenCalled();
  });

  it('skips 10 seconds when loaded and shows load errors', async () => {
    const controls = playback({ loaded: true, rate: 1.5, error: 'Link expired' });
    await render(<AudioPlayer playback={controls} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Back 10 seconds' }));
    expect(controls.skip).toHaveBeenCalledWith(-10);
    expect(screen.getByText('1.5×')).toBeTruthy();
    expect(screen.getByText('Link expired')).toBeTruthy();
  });
});
