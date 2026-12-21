import { useMemo, type ReactNode } from 'react';
import { useRouter, type Href } from 'expo-router';
import { z } from 'zod';
import { CopilotKitProvider, useAgentContext, useFrontendTool } from '@copilotkit/react-native/headless';
import { GenerativeUIProvider } from '@copilotkit/react-native/generative-ui';

import { config } from '@/lib/config';
import { noteDiagnostic } from '@/lib/diagnostics';
import { usePersona } from '@/stores/session';

import { koraUI } from './catalog/native-catalog';
import { recordTypes } from './catalog/schema';
import { AskUserTools } from './components/AskUserTools';
import { useComposedContext, type PageContextEnvelope } from './pageContext';
import { navigablePages, navigationCatalogue, resolveNavigation } from './navigation';
import { recordHref } from './records';
import { AGENT_ID } from './useAskChat';
import { useAccessToken } from './useAccessToken';
import { usePlanFrames } from './plan';
import { ScreenTools } from './screen/ScreenTools';
import { ScreenUi } from './screen/ScreenUi';
import { AreaOverlay } from './share/AreaOverlay';
import { VoiceController } from './voice/VoiceController';
import { useVoiceStore } from './voice/voiceStore';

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
        <NavigateTool />
        <EndVoiceTool />
        <ScreenTools />
        <AskUserTools />
        <PlanFrames />
        <VoiceController />
        {children}
        <AreaOverlay />
        <ScreenUi />
      </GenerativeUIProvider>
    </CopilotKitProvider>
  );
}

/** Sends the composed context, or nothing when there is none (ASK-UX-12, -13). */
function PageContextPublisher() {
  const { envelope } = useComposedContext();
  const spoken = useVoiceStore((s) => s.requested);
  // Spoken questions say so, so the answer is written to be read aloud (ASK-VOICE-32).
  const sent = spoken ? { ...(envelope ?? NO_PAGE), modality: 'voice' as const } : envelope;
  return sent ? <PublishEnvelope envelope={sent} /> : null;
}

const NO_PAGE: PageContextEnvelope = { version: 1, surface: 'mobile', route: '' };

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

/**
 * "Take me to…": any screen the user may open, by name (AK17). It only moves the user; anything that
 * changes data stays a plan (ASK-VOICE-51).
 */
function NavigateTool() {
  const router = useRouter();
  const persona = usePersona();
  const pages = useMemo(() => navigablePages(persona), [persona]);
  useFrontendTool(
    {
      name: 'navigate',
      description:
        'Take the user to a screen of the app. Pick the screen whose words match what they asked for. The conversation stays open. Screens:\n' +
        navigationCatalogue(pages),
      parameters: z.object({ page: z.string() }),
      handler: async ({ page }) => {
        const target = resolveNavigation(page, persona);
        if (!target.ok) return target.message;
        router.navigate(target.route as Href);
        return `Opened ${target.title}.`;
      },
    },
    [pages, persona],
  );
  return null;
}

/**
 * "That's all, goodbye": Kora ends the voice conversation. It says a short goodbye first; the voice
 * controller then closes the panel and hangs up the room.
 */
function EndVoiceTool() {
  useFrontendTool({
    name: 'end_voice',
    description:
      'End the voice conversation. Call it when the user says they are done, asks you to stop, hang up or close voice mode, or says goodbye. Then reply with one short goodbye.',
    parameters: z.object({}),
    handler: async () => {
      const voice = useVoiceStore.getState();
      if (!voice.requested) return 'Voice mode is not on.';
      voice.set({ endAfterSpeech: true });
      return 'Voice mode will close once you have said goodbye.';
    },
  });
  return null;
}

/** Plans update live, and a settled plan says so with a toast (AK07). */
function PlanFrames() {
  usePlanFrames();
  return null;
}
