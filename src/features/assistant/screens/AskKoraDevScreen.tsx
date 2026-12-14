import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import * as Crypto from 'expo-crypto';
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
import { ListRow } from '@/ui/ListRow';
import { Section } from '@/ui/Card';
import { Text } from '@/ui/Text';

import { chartFixture, metricFixture, tableFixture } from '../catalog/fixtures';
import { koraUI } from '../catalog/native-catalog';
import { Chart, DataTable, MetricCard } from '../components/KoraComponents';
import { PlanCard } from '../components/PlanCard';
import { readPlanInterrupt } from '../plan';
import { useAssistantThreads } from '../api';
import { useAccessToken } from '../useAccessToken';
import { useThreadHistory } from '../useThreadHistory';
import { toolLabelAfter } from '../toolStatus';

const AGENT_ID = 'ask_kora';
/** The assistant runtime runs in the web app (ASK-AGUI-10). */
const RUNTIME_URL = `${config.webBaseUrl}/api/copilotkit`;

/**
 * Dev screen: a bare Ask Kora chat over the assistant runtime, plus the catalog gallery. Not a product
 * surface (the sheet arrives in AK03). AK00 proved the bearer header, page context, a frontend tool,
 * server-built surfaces and the plan interrupt on a device. AK01 adds conversations from the API, history
 * reloaded on switch and on return to the foreground, stop, and run notices.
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
  const [threadId, setThreadId] = useState(() => Crypto.randomUUID());
  const threads = useAssistantThreads();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toolLabel, setToolLabel] = useState<string | null>(null);
  useThreadHistory(agent, threadId);

  useEffect(() => {
    const subscription = agent.subscribe({
      onCustomEvent: ({ event }) => {
        const value = event.value as { message?: string } | undefined;
        if (event.name === 'kora.notice' && value?.message) setNotice(value.message);
        setToolLabel((current) => toolLabelAfter(current, event));
      },
      onRunFinalized: () => setToolLabel(null),
      onRunErrorEvent: () => setError('Ask Kora could not finish this answer. Try again.'),
    });
    return () => subscription.unsubscribe();
  }, [agent]);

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
    setNotice(null);
    setError(null);
    agent.addMessage({ id: Crypto.randomUUID(), role: 'user', content });
    setText('');
    copilotkit
      .runAgent({ agent })
      .catch(() => setError('Ask Kora could not answer. Try again.'))
      .finally(() => void threads.refetch());
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      testID="ask-kora-dev"
    >
      <Section title="Conversations">
        <View testID="kora-threads">
          <ListRow title="New conversation" onPress={() => setThreadId(Crypto.randomUUID())} testID="kora-new-thread" />
          {(threads.data ?? []).map((thread) => (
            <ListRow
              key={thread.id}
              title={thread.title || 'New conversation'}
              subtitle={thread.id === threadId ? 'Open' : undefined}
              onPress={() => setThreadId(thread.id)}
              testID={`kora-thread-${thread.id}`}
            />
          ))}
        </View>
      </Section>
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
            <Text variant="footnote" color="textMuted" testID="kora-status">
              {toolLabel ? `${toolLabel}…` : 'Thinking…'}
            </Text>
          ) : null}
        </View>
        {notice ? (
          <Text variant="footnote" testID="kora-notice">
            {notice}
          </Text>
        ) : null}
        {error ? (
          <Text variant="footnote" color="critical" testID="kora-error">
            {error}
          </Text>
        ) : null}
        <Input label="Message" value={text} onChangeText={setText} onSubmitEditing={send} testID="kora-input" />
        {agent.isRunning ? (
          <Button title="Stop" variant="secondary" onPress={() => copilotkit.stopAgent({ agent })} testID="kora-stop" />
        ) : (
          <Button title={isReady ? 'Send' : 'Connecting…'} disabled={busy} onPress={send} testID="kora-send" />
        )}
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
