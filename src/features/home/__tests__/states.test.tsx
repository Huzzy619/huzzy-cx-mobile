import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Fleet } from '../api';
import { FleetTiles, TopIssueCard } from '../components/HomeParts';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/lib/config', () => ({
  config: { webBaseUrl: 'https://app.kora.test', apiBaseUrl: 'http://api.test', appEnv: 'development' },
}));
jest.mock('@/api', () => ({ api: {}, unwrap: jest.fn() }));
jest.mock('@/lib/query/client', () => ({ queryClient: { setQueriesData: jest.fn() } }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: 'medium', Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const fleet: Fleet = {
  conversations: 40,
  finished: 30,
  ai_resolved_rate: 70,
  escalated_rate: 20,
  abandoned_rate: 10,
  avg_handle_seconds: 80,
  delta: { ai_resolved_rate: 5, escalated_rate: -2, conversations: 4 },
  series: { conversations: [10, 30], ai_resolved_rate: [60, 70], escalated_rate: [25, 20] },
};

describe('Home states', () => {
  beforeEach(() => mockPush.mockClear());

  it('says calmly when nothing needs the owner', async () => {
    await render(<TopIssueCard issue={null} />);
    expect(screen.getByText('Nothing needs you right now')).toBeTruthy();
  });

  it('shows the top issue with its action, opening web pages via /open-on-web', async () => {
    await render(
      <TopIssueCard
        issue={{
          kind: 'credits_low',
          title: 'Credits are running low',
          detail: '40 credits left.',
          action_label: 'Top up on web',
          target: 'web',
          path: '/app/settings/billing',
        }}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Top up on web' }));
    expect(mockPush).toHaveBeenCalledWith(
      `/open-on-web?url=${encodeURIComponent('https://app.kora.test/app/settings/billing')}`,
    );
  });

  it('shows credits as the cost tile when the role can see billing', async () => {
    await render(<FleetTiles fleet={fleet} credits={{ balance: 40, low: true }} />);
    expect(screen.getByLabelText('AI resolved: 70%, change 5 pts')).toBeTruthy();
    expect(screen.getByLabelText('Escalated: 20%, change -2 pts')).toBeTruthy();
    expect(screen.getByText('Credits left · low')).toBeTruthy();
    expect(screen.queryByText('Average handle')).toBeNull();
  });

  it('falls back to handle time without billing access', async () => {
    await render(<FleetTiles fleet={fleet} credits={null} />);
    expect(screen.getByText('Average handle')).toBeTruthy();
  });
});
