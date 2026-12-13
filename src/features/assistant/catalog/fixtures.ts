/**
 * Sample props for each catalog component, checked against the shared schemas. The same values as the
 * web fixtures (huzzy-cx/src/features/assistant/catalog/fixtures.ts) and the API's demo data.
 */
import { koraComponentSchemas as schemas } from './schema';

export const metricFixture = schemas.MetricCard.props.parse({
  label: 'Answered calls',
  value: '1,284',
  delta: '+4.1%',
  trend: 'up',
  caption: 'Demo data',
});

export const chartFixture = schemas.Chart.props.parse({
  title: 'Calls per hour',
  kind: 'line',
  series: [
    {
      name: 'Answered',
      points: [
        { x: '08:00', y: 92 },
        { x: '10:00', y: 188 },
        { x: '12:00', y: 241 },
        { x: '14:00', y: 230 },
        { x: '16:00', y: 207 },
        { x: '18:00', y: 126 },
      ],
    },
  ],
});

export const tableFixture = schemas.DataTable.props.parse({
  title: 'Busiest queues',
  columns: [
    { key: 'queue', label: 'Queue' },
    { key: 'waiting', label: 'Waiting', align: 'end' },
    { key: 'sla', label: 'Service level', align: 'end' },
  ],
  rows: [
    { queue: 'Billing', waiting: 7, sla: '81%' },
    { queue: 'Support', waiting: 4, sla: '90%' },
    { queue: 'Sales', waiting: 1, sla: '97%' },
  ],
});
