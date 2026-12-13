import { fireEvent, render, screen } from '@testing-library/react-native';

import type { TimelineItem } from '../api';
import { TimelineRow } from '../components/TimelineRow';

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

  it('tool steps read in plain words and open to masked fields', async () => {
    await render(
      <TimelineRow
        item={item({
          kind: 'tool',
          text: 'getAccountSummary',
          provenance: 'verified',
          payload: { status: 'succeeded', result: { phone: '+2348012345678', status: 'active' } },
        })}
        last={false}
      />,
    );
    expect(screen.getByText('Get account summary')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
    expect(screen.queryByText('active')).toBeNull();
    await fireEvent.press(screen.getByTestId('timeline-details-toggle'));
    expect(screen.getByText('WHAT IT RETURNED')).toBeTruthy();
    expect(screen.getByText('active')).toBeTruthy();
    expect(screen.queryByText(/8012345678/)).toBeNull();
  });

  it('failed tools say so', async () => {
    await render(<TimelineRow item={item({ kind: 'tool', text: 'Block card', provenance: 'failed' })} last />);
    expect(screen.getByText('Failed')).toBeTruthy();
  });
});

const check = (over: Record<string, unknown> = {}) => ({
  route: 'continue',
  source: 'jev',
  signals: { route: 0.92, customer_asks_for_human: 0.7, anger_detected: 0.1, anger_detected_confidence: 1 },
  ...over,
});

describe('TimelineRow handover checks', () => {
  it('a single check shows decision, confidence, source and risk bars without certainty keys', async () => {
    await render(
      <TimelineRow
        item={item({
          kind: 'ai',
          provenance: 'ai',
          at: '2026-12-04T10:00:12Z',
          at_ms: 12_000,
          text: 'Handover check: stayed with the AI agent',
          payload: check({ at: '2026-12-04T10:00:12Z' }),
        })}
        last
      />,
    );
    expect(screen.getByText('00:12')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('timeline-details-toggle'));
    expect(screen.getByText('Stayed with the AI agent')).toBeTruthy();
    expect(screen.getByText('92%')).toBeTruthy();
    expect(screen.getByText('Fast classifier')).toBeTruthy();
    expect(screen.getByText('Customer asks for human')).toBeTruthy();
    expect(screen.getByText('70%')).toBeTruthy();
    expect(screen.queryByText('Route')).toBeNull();
    expect(screen.queryByText('Anger detected confidence')).toBeNull();
  });

  it('folded checks without times say so and list each check by number', async () => {
    await render(
      <TimelineRow
        item={item({
          kind: 'ai',
          provenance: 'ai',
          at_ms: 0,
          text: 'Handover checks: stayed with the AI agent (2)',
          payload: { checks: [check(), check({ signals: { customer_asks_for_human: 0.2 } })] },
        })}
        last
      />,
    );
    expect(screen.getByText('Time not recorded')).toBeTruthy();
    expect(screen.queryByText('00:00')).toBeNull();
    await fireEvent.press(screen.getByTestId('timeline-details-toggle'));
    expect(screen.getByText('2, one after each caller turn')).toBeTruthy();
    expect(screen.getByText('HIGHEST EACH SIGNAL REACHED')).toBeTruthy();
    expect(screen.getByText('Times were not recorded for checks on this call.')).toBeTruthy();
    expect(screen.getByText('#1')).toBeTruthy();
    expect(screen.getByText('#2')).toBeTruthy();
  });

  it('other AI steps have nothing to open', async () => {
    await render(<TimelineRow item={item({ kind: 'ai', provenance: 'ai', text: 'Summary drafted' })} last />);
    expect(screen.queryByTestId('timeline-details-toggle')).toBeNull();
  });
});
