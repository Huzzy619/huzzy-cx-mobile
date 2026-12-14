import { createGenerativeUI } from '@copilotkit/react-native/generative-ui';

import * as kora from '../components/KoraComponents';
import { KORA_CATALOG_ID, koraComponentSchemas as schemas } from './schema';

/**
 * The Ask Kora catalog with native components. Names, descriptions and prop schemas come from the shared
 * schema (generated from the web repo); only the rendered components are mobile's own.
 */
export const koraUI = createGenerativeUI({
  id: KORA_CATALOG_ID,
  components: {
    Stack: { ...schemas.Stack, component: kora.Stack },
    MetricCard: { ...schemas.MetricCard, component: kora.MetricCard },
    StatRow: { ...schemas.StatRow, component: kora.StatRow },
    Chart: { ...schemas.Chart, component: kora.Chart },
    DataTable: { ...schemas.DataTable, component: kora.DataTable },
    Markdown: { ...schemas.Markdown, component: kora.Markdown },
    Callout: { ...schemas.Callout, component: kora.Callout },
    InteractionCard: { ...schemas.InteractionCard, component: kora.InteractionCard },
    InteractionList: { ...schemas.InteractionList, component: kora.InteractionList },
    TranscriptExcerpt: { ...schemas.TranscriptExcerpt, component: kora.TranscriptExcerpt },
    AgentCard: { ...schemas.AgentCard, component: kora.AgentCard },
    LiveCallCard: { ...schemas.LiveCallCard, component: kora.LiveCallCard },
    QueueStatus: { ...schemas.QueueStatus, component: kora.QueueStatus },
    BillingSummary: { ...schemas.BillingSummary, component: kora.BillingSummary },
    ChoiceChips: { ...schemas.ChoiceChips, component: kora.ChoiceChips },
    ConfirmCard: { ...schemas.ConfirmCard, component: kora.ConfirmCard },
  },
});
