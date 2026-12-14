/**
 * Sample props for every catalog component, parsed with the shared schemas so a fixture that drifts from
 * the catalog fails here. `fixtures.json` is copied from the web repo by its export script; the web
 * gallery, the API and these tests all use the same values (ASK-MOB-13).
 */
import raw from './fixtures.json';
import { koraComponentSchemas as schemas, type KoraComponentName } from './schema';

type Fixture = { component: KoraComponentName; props: unknown };

function parse<N extends KoraComponentName>(name: keyof typeof raw, component: N) {
  const fixture = raw[name] as Fixture;
  if (fixture.component !== component) throw new Error(`${name} is not a ${component}`);
  return schemas[component].props.parse(fixture.props) as ReturnType<(typeof schemas)[N]['props']['parse']>;
}

export const metricFixture = parse('metric', 'MetricCard');
export const statRowFixture = parse('statRow', 'StatRow');
export const chartFixture = parse('chart', 'Chart');
export const barChartFixture = parse('barChart', 'Chart');
export const stackedChartFixture = parse('stackedChart', 'Chart');
export const tableFixture = parse('table', 'DataTable');
export const markdownFixture = parse('markdown', 'Markdown');
export const calloutFixture = parse('callout', 'Callout');
export const interactionCardFixture = parse('interactionCard', 'InteractionCard');
export const interactionListFixture = parse('interactionList', 'InteractionList');
export const transcriptExcerptFixture = parse('transcriptExcerpt', 'TranscriptExcerpt');
export const agentCardFixture = parse('agentCard', 'AgentCard');
export const liveCallCardFixture = parse('liveCallCard', 'LiveCallCard');
export const queueStatusFixture = parse('queueStatus', 'QueueStatus');
export const liveQueueStatusFixture = parse('liveQueueStatus', 'QueueStatus');
export const billingSummaryFixture = parse('billingSummary', 'BillingSummary');
export const choiceChipsFixture = parse('choiceChips', 'ChoiceChips');
export const confirmCardFixture = parse('confirmCard', 'ConfirmCard');
