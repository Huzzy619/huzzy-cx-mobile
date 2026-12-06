import { fireEvent, render, screen } from '@testing-library/react-native';

import type { TimelineItem } from '../api';
import { TimelineRow, TurnRow } from '../components/TimelineRow';

const item = (over: Partial<TimelineItem>): TimelineItem =>
  ({
    kind: 'event',
    at: '2026-12-04T10:00:00Z',
    at_ms: 0,
    text: '',
    provenance: 'system',
    payload: {},
    order: 0,
    ...over,
  }) as TimelineItem;

describe('TimelineRow', () => {
  it('shows the offset and marks AI turns', async () => {
    await render(
      <TimelineRow item={item({ kind: 'ai', at_ms: 65_000, text: 'I can help with that', provenance: 'ai' })} last />,
    );
    expect(screen.getByText('01:05')).toBeTruthy();
    expect(screen.getByText('I can help with that')).toBeTruthy();
    expect(screen.getByText('AI')).toBeTruthy();
  });

  it('tool calls show status and expand to a masked result', async () => {
    await render(
      <TimelineRow
        item={item({
          kind: 'tool',
          text: 'Looked up account',
          provenance: 'verified',
          payload: { result: { phone: '+2348012345678', status: 'active' } },
        })}
        last={false}
      />,
    );
    expect(screen.getByText('Done')).toBeTruthy();
    expect(screen.queryByText(/active/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show tool result' }));
    const result = screen.getByText(/active/);
    expect(result.props.children).not.toContain('8012345678');
  });

  it('failed tools say so', async () => {
    await render(<TimelineRow item={item({ kind: 'tool', text: 'Block card', provenance: 'failed' })} last />);
    expect(screen.getByText('Failed')).toBeTruthy();
  });
});

describe('TurnRow', () => {
  it('labels the speaker and masks numbers', async () => {
    await render(<TurnRow turn={{ speaker: 'customer', text: 'My number is 08012345678' }} />);
    expect(screen.getByText('Customer')).toBeTruthy();
    expect(screen.queryByText(/08012345678/)).toBeNull();
  });
});
