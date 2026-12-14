import { Stack } from 'expo-router';
import { View } from 'react-native';

import { formatDuration } from '@/core/format';
import { openOnWeb } from '@/lib/web';
import { makeStyles } from '@/theme';
import { Badge, BarList, Button, Card, MetricTile, Screen, Section, Text } from '@/ui';

import { useVoiceAgent } from '../api';
import { agentStatus, liveVersion } from '../model';
import { usePageContext } from '@/features/assistant';

const pct = (value: number | null | undefined) => (value == null ? '—' : `${Math.round(value)}%`);

/** One voice agent: live version and the last 7 days' performance. "Edit on web" for the rest. */
export function VoiceAgentScreen({ id }: { id: string }) {
  const styles = useStyles();
  const query = useVoiceAgent(id);
  usePageContext('voice_agent', {
    entity: { type: 'voice_agent', id, label: query.data ? `AI agent ${query.data.agent.name}` : 'This AI agent' },
  });

  return (
    <Screen query={query}>
      {({ agent, performance }) => {
        const status = agentStatus(agent);
        const version = liveVersion(agent, performance);
        const summary = performance?.summary;
        return (
          <View style={styles.content}>
            <Stack.Screen options={{ title: agent.name }} />
            <View style={styles.head}>
              <Badge label={status.label} tone={status.tone} />
              <Text variant="footnote" color="textMuted">
                {version ? `Live version ${version}` : 'Not published yet'}
              </Text>
            </View>

            <Section title="Last 7 days">
              <View style={styles.grid}>
                <View style={styles.cell}>
                  <MetricTile label="Conversations" value={String(summary?.conversations ?? 0)} />
                </View>
                <View style={styles.cell}>
                  <MetricTile label="AI resolved" value={pct(summary?.ai_resolved_rate)} ai />
                </View>
                <View style={styles.cell}>
                  <MetricTile label="Escalated" value={pct(summary?.escalated_rate)} />
                </View>
                <View style={styles.cell}>
                  <MetricTile label="Average handle" value={formatDuration(summary?.avg_handle_seconds)} />
                </View>
              </View>
            </Section>

            <Section title="Why it handed over">
              <Card style={styles.card}>
                <BarList
                  items={(performance?.escalation_reasons ?? [])
                    .slice(0, 5)
                    .map((row) => ({ key: row.key, label: row.label, value: row.count }))}
                  empty="No handovers in the last 7 days."
                />
              </Card>
            </Section>

            <Button
              title="Edit on web"
              variant="secondary"
              onPress={() => openOnWeb(`/app/designer/voice-agents/${agent.id}`)}
              testID="voice-agent-edit-web"
            />
          </View>
        );
      }}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.xxl },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.md },
  cell: { flexBasis: '47%', flexGrow: 1 },
  card: { padding: t.space.lg },
}));
