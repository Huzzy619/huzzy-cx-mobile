import { useMemo, type ReactNode } from 'react';
import { useRouter } from 'expo-router';
import { z } from 'zod';
import { CopilotKitProvider, useAgentContext, useFrontendTool } from '@copilotkit/react-native/headless';
import { GenerativeUIProvider } from '@copilotkit/react-native/generative-ui';

import { config } from '@/lib/config';
import { noteDiagnostic } from '@/lib/diagnostics';

import { koraUI } from './catalog/native-catalog';
import { recordTypes } from './catalog/schema';
import { AskUserTools } from './components/AskUserTools';
import { useComposedContext, type PageContextEnvelope } from './pageContext';
import { recordHref } from './records';
import { AGENT_ID } from './useAskChat';
import { useAccessToken } from './useAccessToken';
import { usePlanFrames } from './plan';

/** The assistant runtime runs in the web app (ASK-AGUI-10). */
const RUNTIME_URL = `${config.webBaseUrl}/api/copilotkit`;

/**
 * Ask Kora for the signed-in app: the runtime connection, the page context the agent receives with every
 * message (ASK-CTX-01, -11), `open_record`, and the clarifying questions. Mounted above the tab shell, so the sheet, the Ask tab and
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
        <AskUserTools />
        <PlanFrames />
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
      type: z.enum(recordTypes),
      id: z.string(),
    }),
    handler: async ({ type, id }) => {
      router.push(recordHref(type, id));
      return `Opened ${type} ${id}.`;
    },
  });
  return null;
}

/** Plans update live, and a settled plan says so with a toast (AK07). */
function PlanFrames() {
  usePlanFrames();
  return null;
}
