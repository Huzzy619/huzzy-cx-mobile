import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text as RNText } from 'react-native';

import { ApiError } from '@/api/errors';
import { Badge, Button, Delta, MaskedValue, ProvenanceLabel, Screen, StatusBadge } from '@/ui';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: 'medium', Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

describe('Button', () => {
  it('is an accessible button that fires onPress', async () => {
    const onPress = jest.fn();
    await render(<Button title="Accept" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Accept' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is disabled and busy while loading', async () => {
    const onPress = jest.fn();
    await render(<Button title="Save" loading onPress={onPress} />);
    const button = screen.getByRole('button');
    expect(button.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('badges', () => {
  it('always carries text, never colour alone', async () => {
    await render(
      <>
        <Badge label="Live" tone="info" />
        <StatusBadge status="in_progress" />
        <ProvenanceLabel kind="ai" />
      </>,
    );
    expect(screen.getByText('Live')).toBeTruthy();
    expect(screen.getByText('In progress')).toBeTruthy();
    expect(screen.getByText('AI')).toBeTruthy();
  });
});

describe('Delta', () => {
  it('shows a signed change with its unit', async () => {
    await render(<Delta change={-3} unit=" pts" />);
    expect(screen.getByText('−3 pts')).toBeTruthy();
  });

  // A bare "0" next to a count reads as a second value.
  it('says "No change" instead of zero', async () => {
    await render(<Delta change={0} unit="" />);
    expect(screen.getByText('No change')).toBeTruthy();
  });
});

describe('MaskedValue', () => {
  it('shows only the masked form until revealed, then hides again', async () => {
    const onReveal = jest.fn().mockResolvedValue('+234 801 234 5678');
    await render(<MaskedValue masked="+234 •••• 678" onReveal={onReveal} />);
    expect(screen.queryByText('+234 801 234 5678')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Reveal' }));
    expect(await screen.findByText('+234 801 234 5678')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Hide' }));
    expect(screen.getByText('+234 •••• 678')).toBeTruthy();
  });

  it('offers no reveal without permission', async () => {
    await render(<MaskedValue masked="•••• 4821" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Screen page states (MOB-CMP-40…45)', () => {
  const base = { data: undefined, error: null, isPending: false };

  it('shows the skeleton after the delay when loading with no cache', async () => {
    jest.useFakeTimers();
    await render(<Screen query={{ ...base, isPending: true }}>{() => null}</Screen>);
    expect(screen.queryByTestId('state-loading')).toBeNull();
    await act(() => jest.advanceTimersByTime(200));
    expect(screen.getByTestId('state-loading')).toBeTruthy();
    jest.useRealTimers();
  });

  it('renders data', async () => {
    await render(<Screen query={{ ...base, data: ['a'] }}>{(d) => <RNText>{`rows ${d.length}`}</RNText>}</Screen>);
    expect(screen.getByText('rows 1')).toBeTruthy();
  });

  it('explains an empty result', async () => {
    await render(
      <Screen
        query={{ ...base, data: [] as string[] }}
        isEmpty={(d) => d.length === 0}
        empty={{ title: 'Nothing here' }}
      >
        {() => null}
      </Screen>,
    );
    expect(screen.getByTestId('state-empty')).toBeTruthy();
    expect(screen.getByText('Nothing here')).toBeTruthy();
  });

  it('shows the error panel with retry and support code', async () => {
    const refetch = jest.fn();
    await render(
      <Screen query={{ ...base, error: new ApiError(500, 'Server error', null, 'm-abc'), refetch }}>
        {() => null}
      </Screen>,
    );
    expect(screen.getByTestId('state-error')).toBeTruthy();
    expect(screen.getByText('Support code m-abc')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('shows the forbidden gate on 403, not an error', async () => {
    await render(<Screen query={{ ...base, error: new ApiError(403, 'Forbidden', null, null) }}>{() => null}</Screen>);
    expect(screen.getByTestId('state-forbidden')).toBeTruthy();
    expect(screen.queryByTestId('state-error')).toBeNull();
  });

  it('keeps cached data offline with an as-of label', async () => {
    await render(
      <Screen query={{ ...base, data: ['a'], dataUpdatedAt: Date.now() }} offline>
        {() => <RNText>cached</RNText>}
      </Screen>,
    );
    expect(screen.getByText('cached')).toBeTruthy();
    expect(screen.getByTestId('freshness').props.children).toMatch(/^Offline · as of/);
  });
});
