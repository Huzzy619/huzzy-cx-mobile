/**
 * M13 automated accessibility scan (MOB-PRIN-50): every pressable control in the shared
 * components and the busiest agent surfaces has a role and a name. Whole screens are scanned on
 * device by the Maestro flows in e2e/a11y, which find everything by accessibility label only.
 */
import { render, screen } from '@testing-library/react-native';
import { Text as RNText } from 'react-native';

import { Keypad } from '@/features/calling/components/Keypad';
import { MessageBubble, type Bubble } from '@/features/desk/components/MessageBubble';
import { OfferCard } from '@/features/desk/components/OfferCard';
import { unlabelledControls } from '@/testing/a11y';
import { Button, ListRow, MaskedValue, OtpInput, SegmentedControl } from '@/ui';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: 'medium', Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const noop = () => undefined;

describe('the scan itself', () => {
  it('reports a pressable with no role and no name', async () => {
    const { Pressable } = jest.requireActual('react-native');
    await render(<Pressable onPress={noop} testID="bare" />);
    expect(unlabelledControls(screen.root)).toEqual(['testID=bare: no role', 'testID=bare: no label']);
  });

  it('accepts text inside a control as its name', async () => {
    const { Pressable } = jest.requireActual('react-native');
    await render(
      <Pressable onPress={noop} accessibilityRole="button">
        <RNText>Retry</RNText>
      </Pressable>,
    );
    expect(unlabelledControls(screen.root)).toEqual([]);
  });
});

describe('shared components', () => {
  it('have no unlabelled controls', async () => {
    await render(
      <>
        <Button title="Accept" onPress={noop} />
        <Button title="Decline" variant="secondary" onPress={noop} />
        <ListRow title="Notifications" chevron onPress={noop} />
        <MaskedValue masked="+234 ••• ••• 4821" onReveal={async () => '+234 803 000 4821'} />
        <SegmentedControl
          segments={[
            { value: 'open', label: 'Open' },
            { value: 'done', label: 'Done' },
          ]}
          value="open"
          onChange={noop}
        />
        <OtpInput value="12" onChange={noop} autoFocus={false} />
      </>,
    );
    expect(unlabelledControls(screen.root)).toEqual([]);
  });
});

describe('agent surfaces', () => {
  it('an offer card', async () => {
    await render(
      <OfferCard
        offer={{
          id: 'o1',
          interaction_id: 'i1',
          channel: 'voice',
          created_at: '2026-12-06T10:00:00Z',
          expires_at: new Date(Date.now() + 30_000).toISOString(),
          status: 'offered',
          verification_state: 'cleared',
          is_simulation: false,
          customer_ref: 'Ada Obi',
          summary_line: 'Wants a refund',
        }}
        totalSeconds={30}
        busy={false}
        onAccept={noop}
        onDecline={noop}
        onPreview={noop}
      />,
    );
    expect(unlabelledControls(screen.root)).toEqual([]);
  });

  it('the call keypad', async () => {
    await render(<Keypad onKey={noop} />);
    expect(unlabelledControls(screen.root)).toEqual([]);
  });

  it('a message with attachments and a failed send', async () => {
    const message: Bubble = {
      id: 'm1',
      body: 'Here is the receipt',
      direction: 'inbound',
      status: 'failed',
      created_at: null,
      error: 'Not delivered',
      attachments: [{ id: 'a1', kind: 'image', filename: '' } as Bubble['attachments'][number]],
    };
    await render(<MessageBubble message={message} interactionId="i1" onRetry={noop} />);
    expect(unlabelledControls(screen.root)).toEqual([]);
  });
});
