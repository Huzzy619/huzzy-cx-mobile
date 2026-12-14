import { useMemo, type ReactNode } from 'react';
import { useRouter, type Href } from 'expo-router';
import { z } from 'zod';
import { CopilotKitProvider, useAgentContext, useFrontendTool } from '@copilotkit/react-native/headless';
import { GenerativeUIProvider } from '@copilotkit/react-native/generative-ui';

import { config } from '@/lib/config';
import { noteDiagnostic } from '@/lib/diagnostics';

import { koraUI } from './catalog/native-catalog';
import { useComposedContext, type PageContextEnvelope } from './pageContext';
import { AGENT_ID } from './useAskChat';
import { useAccessToken } from './useAccessToken';

/** The assistant runtime runs in the web app (ASK-AGUI-10). */
const RUNTIME_URL = `${config.webBaseUrl}/api/copilotkit`;

/** Where each record type opens in the app. */
export const RECORD_ROUTES = {
  interaction: '/conversations',
  customer: '/customers',
  campaign: '/campaigns',
  voice_agent: '/agents',
} as const;

/**
 * Ask Kora for the signed-in app: the runtime connection, the page context the agent receives with every
 * message (ASK-CTX-01, -11), and `open_record`. Mounted above the tab shell, so the sheet, the Ask tab and
 * long-press all share one conversation.
 */
export function AssistantProvider({ children }: { children: ReactNode }) {
  const token = useAccessToken();
  const headers = useMemo(
    (): Record<string, string> => ({
      'X-Kora-Surface': 'mobile',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token],
  );
  return (
    <CopilotKitProvider
      runtimeUrl={RUNTIME_URL}
      headers={headers}
      onError={({ code }) => noteDiagnostic(`ask-kora error ${code}`)}
    >
      <GenerativeUIProvider ui={koraUI} agentIds={[AGENT_ID]}>
        <PageContextPublisher />
        <OpenRecordTool />
        {children}
      </GenerativeUIProvider>
    </CopilotKitProvider>
  );
}

/** Sends the composed context, or nothing when there is none (ASK-UX-12, -13). */
function PageContextPublisher() {
  const { envelope } = useComposedContext();
  return envelope ? <PublishEnvelope envelope={envelope} /> : null;
}

function PublishEnvelope({ envelope }: { envelope: PageContextEnvelope }) {
  useAgentContext({ description: 'kora.page_context', value: envelope });
  return null;
}

function OpenRecordTool() {
  const router = useRouter();
  useFrontendTool({
    name: 'open_record',
    description: 'Open a record in the app, e.g. an interaction or a customer. The conversation stays open.',
    parameters: z.object({
      type: z.enum(Object.keys(RECORD_ROUTES) as [keyof typeof RECORD_ROUTES]),
      id: z.string(),
    }),
    handler: async ({ type, id }) => {
      router.push(`${RECORD_ROUTES[type]}/${encodeURIComponent(id)}` as Href);
      return `Opened ${type} ${id}.`;
    },
  });
  return null;
}
