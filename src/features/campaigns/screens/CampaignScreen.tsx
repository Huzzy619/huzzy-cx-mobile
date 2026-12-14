import { Stack } from 'expo-router';
import { View } from 'react-native';

import { ApiError } from '@/api/errors';
import { formatDateTime } from '@/core/format';
import { openOnWeb } from '@/lib/web';
import { useSession } from '@/stores/session';
import { makeStyles } from '@/theme';
import { Badge, Button, confirmAction, MetricTile, Screen, Section, Text, toast } from '@/ui';

import { useCampaign, useCampaignRun, useCampaigns } from '../api';
import { campaignStatus, runAction } from '../model';
import { usePageContext } from '@/features/assistant';

const PAUSE_REASON = 'Paused from the Kora app';

/** One campaign: status, progress and its live agent version; pause or resume with confirmation. */
export function CampaignScreen({ id }: { id: string }) {
  const styles = useStyles();
  const query = useCampaign(id);
  usePageContext('campaign', {
    entity: { type: 'campaign', id, label: query.data ? `Campaign ${query.data.name}` : 'This campaign' },
  });
  const board = useCampaigns();
  const { pause, resume } = useCampaignRun(id);
  const canRun = useSession((s) => Boolean(s.principal?.permissions?.includes('campaigns:run')));
  const progress = board.data?.find((row) => row.id === id);

  const run = (verb: 'pause' | 'resume', name: string) =>
    confirmAction({
      title: verb === 'pause' ? `Pause ${name}?` : `Resume ${name}?`,
      message:
        verb === 'pause'
          ? 'No new calls start. Calls in progress finish normally.'
          : 'Calls start again within the campaign’s calling hours.',
      confirmLabel: verb === 'pause' ? 'Pause' : 'Resume',
      destructive: verb === 'pause',
      onConfirm: async () => {
        try {
          if (verb === 'pause') await pause.mutateAsync(PAUSE_REASON);
          else await resume.mutateAsync();
          toast({ kind: 'success', message: verb === 'pause' ? `${name} is paused` : `${name} is running` });
        } catch (error) {
          toast({ kind: 'error', message: error instanceof ApiError ? error.message : 'Try again in a moment.' });
        }
      },
    });

  return (
    <Screen query={query}>
      {(campaign) => {
        const status = campaignStatus(campaign.status);
        const action = canRun ? runAction(campaign.status) : null;
        return (
          <View style={styles.content}>
            <Stack.Screen options={{ title: campaign.name }} />
            <View style={styles.head}>
              <Badge label={status.label} tone={status.tone} />
              {progress?.agent_name ? (
                <Text variant="footnote" color="textMuted">
                  {progress.agent_version ? `${progress.agent_name} · v${progress.agent_version}` : progress.agent_name}
                </Text>
              ) : null}
            </View>
            {campaign.status === 'paused' && campaign.pause_reason ? (
              <Text variant="footnote" color="textSecondary">{`Paused: ${campaign.pause_reason}`}</Text>
            ) : null}

            {progress ? (
              <Section title="Progress">
                <View style={styles.grid} testID="campaign-progress">
                  <View style={styles.cell}>
                    <MetricTile label="Audience" value={progress.audience_size.toLocaleString()} />
                  </View>
                  <View style={styles.cell}>
                    <MetricTile label="Dialled" value={progress.dialled.toLocaleString()} />
                  </View>
                  <View style={styles.cell}>
                    <MetricTile label="Reached" value={progress.reached.toLocaleString()} />
                  </View>
                  <View style={styles.cell}>
                    <MetricTile label="Completed" value={progress.completed.toLocaleString()} />
                  </View>
                </View>
              </Section>
            ) : null}

            {campaign.run_started_at ? (
              <Text variant="footnote" color="textMuted">{`Started ${formatDateTime(campaign.run_started_at)}`}</Text>
            ) : campaign.scheduled_start ? (
              <Text variant="footnote" color="textMuted">{`Starts ${formatDateTime(campaign.scheduled_start)}`}</Text>
            ) : null}

            {action ? (
              <Button
                title={action === 'pause' ? 'Pause campaign' : 'Resume campaign'}
                variant={action === 'pause' ? 'secondary' : 'primary'}
                loading={pause.isPending || resume.isPending}
                onPress={() => run(action, campaign.name)}
                testID={`campaign-${action}`}
              />
            ) : null}
            <Button
              title="Edit on web"
              variant="ghost"
              onPress={() => openOnWeb(`/app/designer/campaigns/${campaign.id}`)}
            />
          </View>
        );
      }}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.xl },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.md },
  cell: { flexBasis: '47%', flexGrow: 1 },
}));
