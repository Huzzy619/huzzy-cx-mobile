import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { z } from 'zod';
import {
  CopilotKitProvider,
  useAgent,
  useAgentContext,
  useCopilotKit,
  useFrontendTool,
  useInterrupt,
} from '@copilotkit/react-native/headless';
import {
  GenerativeUIActivity,
  GenerativeUIProvider,
  isGenerativeUIActivity,
} from '@copilotkit/react-native/generative-ui';

import { config } from '@/lib/config';
import { noteDiagnostic } from '@/lib/diagnostics';
import { makeStyles } from '@/theme';
import { Button } from '@/ui/Button';
import { Input } from '@/ui/Input';
import { Section } from '@/ui/Card';
import { Text } from '@/ui/Text';

import { chartFixture, metricFixture, tableFixture } from '../catalog/fixtures';
import { koraUI } from '../catalog/native-catalog';
import { Chart, DataTable, MetricCard } from '../components/KoraComponents';
import { PlanCard } from '../components/PlanCard';
import { readPlanInterrupt } from '../plan';
import { useAccessToken } from '../useAccessToken';

const AGENT_ID = 'ask_kora';
/** The assistant runtime runs in the web app (ASK-AGUI-10). */
const RUNTIME_URL = `${config.webBaseUrl}/api/copilotkit`;

/**
 * AK00 dev screen: a bare Ask Kora chat over the assistant runtime, plus the catalog gallery. Not a product
 * surface (the sheet arrives in AK03). It proves the bearer header, page context, a frontend tool,
 * server-built surfaces and the plan interrupt on a device.
 */
export function AskKoraDevScreen() {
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
        <AskKoraDev />
      </GenerativeUIProvider>
    </CopilotKitProvider>
  );
}

const RECORD_ROUTES = { interaction: 'conversations', customer: 'customers', agent: 'agents' } as const;

function AskKoraDev() {
  // The SDK mutates `agent` in place and re-renders through useAgent; the React Compiler would memoize the
  // message list on the unchanged `agent` reference and never show new messages.
  'use no memo';
  const styles = useStyles();
  const router = useRouter();
  const { agent, isReady } = useAgent({ agentId: AGENT_ID });
  const { copilotkit } = useCopilotKit();
  const [text, setText] = useState('');

  useAgentContext({
    description: 'kora.page_context',
    value: { route: '/dev/ask', title: 'Ask Kora dev screen', surface: 'mobile' },
  });

  useFrontendTool({
    name: 'open_record',
    description: 'Open a record in the app, e.g. an interaction or a customer.',
    parameters: z.object({ type: z.enum(['interaction', 'customer', 'agent']), id: z.string() }),
    handler: async ({ type, id }) => {
      router.push(`/${RECORD_ROUTES[type]}/${encodeURIComponent(id)}` as Href);
      return `Opened ${type} ${id}.`;
    },
  });

  const interrupt = useInterrupt({
    agentId: AGENT_ID,
    renderInChat: false,
    enabled: (event) => readPlanInterrupt(event.value) !== null,
    // `enabled` lets only plans through; render must still return an element.
    render: ({ event, resolve }) => {
      const plan = readPlanInterrupt(event.value);
      return plan ? <PlanCard plan={plan} onDecide={(decision) => resolve(decision)} /> : <></>;
    },
  });

  const busy = !isReady || agent.isRunning;
  const send = () => {
    const content = text.trim();
    if (!content || busy) return;
    agent.addMessage({ id: `user-${Date.now()}`, role: 'user', content });
    setText('');
    void copilotkit.runAgent({ agent });
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      testID="ask-kora-dev"
    >
      <Section title="Chat">
        <View style={styles.messages} testID="kora-messages">
          {agent.messages.map((message) => {
            if (isGenerativeUIActivity(message)) {
              return <GenerativeUIActivity key={message.id} message={message} agent={agent} />;
            }
            if (message.role !== 'user' && message.role !== 'assistant') return null;
            if (typeof message.content !== 'string' || !message.content) return null;
            return (
              <Text key={message.id} variant="body" style={message.role === 'user' ? styles.userMessage : undefined}>
                {message.content}
              </Text>
            );
          })}
          {interrupt}
          {agent.isRunning ? (
            <Text variant="footnote" color="textMuted">
              Thinking…
            </Text>
          ) : null}
        </View>
        <Input label="Message" value={text} onChangeText={setText} onSubmitEditing={send} testID="kora-input" />
        <Button title={isReady ? 'Send' : 'Connecting…'} disabled={busy} onPress={send} testID="kora-send" />
      </Section>
      <Section title="Catalog gallery">
        <View style={styles.messages} testID="kora-gallery">
          <MetricCard {...metricFixture} />
          <Chart {...chartFixture} />
          <DataTable {...tableFixture} />
        </View>
      </Section>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.space.lg, gap: t.space.xl },
  messages: { gap: t.space.md },
  userMessage: {
    alignSelf: 'flex-end',
    backgroundColor: t.colors.sunken,
    borderRadius: t.radius.control,
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.sm,
  },
}));
