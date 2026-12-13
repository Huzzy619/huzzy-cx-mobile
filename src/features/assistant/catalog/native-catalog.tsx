import { createGenerativeUI } from '@copilotkit/react-native/generative-ui';

import { Chart, DataTable, MetricCard, Stack } from '../components/KoraComponents';
import { KORA_CATALOG_ID, koraComponentSchemas as schemas } from './schema';

/**
 * The Ask Kora catalog with native components. Names, descriptions and prop schemas come from the shared
 * schema (generated from the web repo); only the rendered components are mobile's own.
 */
export const koraUI = createGenerativeUI({
  id: KORA_CATALOG_ID,
  components: {
    Stack: { ...schemas.Stack, component: Stack },
    MetricCard: { ...schemas.MetricCard, component: MetricCard },
    Chart: { ...schemas.Chart, component: Chart },
    DataTable: { ...schemas.DataTable, component: DataTable },
  },
});
