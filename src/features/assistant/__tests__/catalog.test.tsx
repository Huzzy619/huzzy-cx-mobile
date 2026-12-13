/**
 * AK00 gate: the native catalog components render from the shared fixtures, and the catalog registers the
 * same components as the shared schema (which the API validates server-built surfaces against).
 */
import { exportA2UICatalog } from '@copilotkit/react-native/generative-ui';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { chartFixture, metricFixture, tableFixture } from '../catalog/fixtures';
import { koraUI } from '../catalog/native-catalog';
import { KORA_CATALOG_ID, koraComponentSchemas } from '../catalog/schema';
import { Chart, DataTable, MetricCard, Stack } from '../components/KoraComponents';
import { PlanCard } from '../components/PlanCard';
import { readPlanInterrupt, type PlanInterrupt } from '../plan';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: 'medium', Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

describe('catalog components', () => {
  it('renders a metric card with its value, change and caption', async () => {
    await render(<MetricCard {...metricFixture} />);
    expect(screen.getByText('1,284')).toBeTruthy();
    expect(screen.getByText('+4.1%')).toBeTruthy();
    expect(screen.getByTestId('kora-metric-card').props.accessibilityLabel).toBe(
      'Answered calls, 1,284, +4.1%, Demo data',
    );
  });

  it('renders a chart that a screen reader can read', async () => {
    await render(<Chart {...chartFixture} />);
    expect(screen.getByText('Calls per hour')).toBeTruthy();
    expect(screen.getByTestId('kora-chart').props.accessibilityLabel).toContain('Answered: 08:00 92, 10:00 188');
  });

  it('renders a bar chart with several series and a legend', async () => {
    await render(
      <Chart
        title="Calls by queue"
        kind="bar"
        series={[
          { name: 'Today', points: [{ x: 'Billing', y: 4 }] },
          { name: 'Yesterday', points: [{ x: 'Billing', y: 6 }] },
        ]}
      />,
    );
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getByText('Yesterday')).toBeTruthy();
  });

  it('renders a table with every row, by column key', async () => {
    await render(<DataTable {...tableFixture} />);
    expect(screen.getByText('Service level')).toBeTruthy();
    expect(screen.getByText('Billing')).toBeTruthy();
    expect(screen.getByText('97%')).toBeTruthy();
  });

  it('stacks its children', async () => {
    await render(
      <Stack gap="lg">
        <MetricCard {...metricFixture} />
        <DataTable {...tableFixture} />
      </Stack>,
    );
    expect(screen.getByTestId('kora-metric-card')).toBeTruthy();
    expect(screen.getByTestId('kora-data-table')).toBeTruthy();
  });
});

describe('the native catalog', () => {
  it('registers every component of the shared schema under the shared id', () => {
    expect(koraUI.id).toBe(KORA_CATALOG_ID);
    const exported = exportA2UICatalog(koraUI, { title: 'Ask Kora', description: 'Ask Kora components' });
    expect(Object.keys(exported.components).sort()).toEqual(Object.keys(koraComponentSchemas).sort());
  });
});

const plan: PlanInterrupt = {
  kind: 'plan',
  plan_id: 'call-1',
  revision: 1,
  title: 'Move two agents to Billing',
  steps: ['Move Ada to Billing', 'Move Tunde to Billing'],
};

describe('plan interrupt', () => {
  it('reads the JSON string the adapter sends', () => {
    expect(readPlanInterrupt(JSON.stringify(plan))).toEqual(plan);
    expect(readPlanInterrupt(plan)).toEqual(plan);
  });

  it('ignores other interrupts and bad JSON', () => {
    expect(readPlanInterrupt('{"kind":"question"}')).toBeNull();
    expect(readPlanInterrupt('not json')).toBeNull();
    expect(readPlanInterrupt(null)).toBeNull();
  });

  it('sends one decision and then locks the card', async () => {
    const onDecide = jest.fn();
    await render(<PlanCard plan={plan} onDecide={onDecide} />);
    expect(screen.getByText('1. Move Ada to Billing')).toBeTruthy();

    // Two taps before the next render: only the first counts.
    await fireEvent.press(screen.getByTestId('kora-plan-approve'));
    await fireEvent.press(screen.getByTestId('kora-plan-reject'));

    expect(onDecide).toHaveBeenCalledTimes(1);
    expect(onDecide).toHaveBeenCalledWith({ decision: 'approve', plan_id: 'call-1', revision: 1 });
    expect(screen.getByText('Approved')).toBeTruthy();
  });
});
