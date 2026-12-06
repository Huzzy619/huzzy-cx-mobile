import { Stack, useRouter } from 'expo-router';
import { View } from 'react-native';

import { openOnWeb } from '@/lib/web';
import { makeStyles } from '@/theme';
import { Badge, Button, ListRow, Screen } from '@/ui';

import { useVoiceAgents } from '../api';
import { agentStatus, weekLine } from '../model';

/** Voice agents (M11): status and last week's key figure. Building and editing stay on the web. */
export function VoiceAgentsScreen() {
  const styles = useStyles();
  const router = useRouter();
  const query = useVoiceAgents();

  return (
    <>
      <Stack.Screen options={{ title: 'Voice agents' }} />
      <Screen
        query={query}
        isEmpty={(data) => data.agents.length === 0}
        empty={{
          title: 'No voice agents yet',
          body: 'Build your first one on the web.',
          action: <Button title="Open on web" onPress={() => openOnWeb('/app/designer/voice-agents')} />,
        }}
      >
        {({ agents, week }) => (
          <View style={styles.content}>
            <View style={styles.group} testID="voice-agents">
              {agents.map((agent, index) => {
                const status = agentStatus(agent);
                return (
                  <ListRow
                    key={agent.id}
                    title={agent.name}
                    subtitle={weekLine(week.get(agent.id))}
                    trailing={<Badge label={status.label} tone={status.tone} />}
                    chevron
                    onPress={() => router.push(`/agents/${agent.id}`)}
                    separator={index < agents.length - 1}
                    testID={`voice-agent-${agent.id}`}
                  />
                );
              })}
            </View>
            <Button
              title="New voice agent on web"
              variant="ghost"
              onPress={() => openOnWeb('/app/designer/voice-agents')}
            />
          </View>
        )}
      </Screen>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.lg },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
}));
