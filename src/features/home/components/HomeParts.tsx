import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatWait, timeAgo } from '@/core/format';
import { enumLabel } from '@/core/labels';
import { config } from '@/lib/config';
import { makeStyles } from '@/theme';
import { Badge, Button, Card, Icon, ListRow, MetricTile, plottable, Section, Text, toast } from '@/ui';

import {
  retryIntegration,
  type ChannelHealth,
  type Fleet,
  type FloorKpis,
  type TopIssue,
  type Workspace,
} from '../api';
import { fleetTiles, HEALTH_TONE, HEALTH_WORD, issueHref, type Tile } from '../model';

/** The one thing to look at first, or a calm "nothing needs you". */
export function TopIssueCard({ issue }: { issue: TopIssue | null | undefined }) {
  const styles = useStyles();
  const router = useRouter();
  if (!issue) {
    return (
      <Card style={styles.issue} testID="home-top-issue-none">
        <View style={styles.issueHead}>
          <Icon name="check" size={18} color="verified" />
          <Text variant="headline" style={styles.flex}>
            Nothing needs you right now
          </Text>
        </View>
      </Card>
    );
  }
  return (
    <Card style={styles.issue} testID="home-top-issue">
      <View style={styles.issueHead}>
        <Icon name="warning" size={18} color="critical" />
        <Text variant="headline" style={styles.flex}>
          {issue.title}
        </Text>
      </View>
      {issue.detail ? (
        <Text variant="footnote" color="textMuted">
          {issue.detail}
        </Text>
      ) : null}
      <Button
        title={issue.action_label}
        onPress={() => router.push(issueHref(issue, config.webBaseUrl) as Href)}
        testID="home-top-issue-action"
      />
    </Card>
  );
}

function TileView({ tile }: { tile: Tile }) {
  const styles = useStyles();
  return (
    <View style={styles.cell}>
      <MetricTile
        label={tile.label}
        value={tile.value}
        change={tile.change}
        betterWhen={tile.betterWhen}
        unit={tile.unit}
        trend={plottable(tile.trend)}
        ai={tile.ai}
        testID={`tile-${tile.key}`}
      />
    </View>
  );
}

/** AI resolution, escalations, volume and cost (credits left; per-conversation cost isn't attributed yet). */
export function FleetTiles({ fleet, credits }: { fleet: Fleet; credits?: { balance: number; low: boolean } | null }) {
  const styles = useStyles();
  const tiles = fleetTiles(fleet);
  const shown: Tile[] = credits
    ? [
        ...tiles.slice(0, 3),
        {
          key: 'credits',
          label: credits.low ? 'Credits left · low' : 'Credits left',
          value: credits.balance.toLocaleString(),
          unit: '',
          betterWhen: 'up',
          trend: [],
        },
      ]
    : tiles;
  return (
    <View style={styles.grid} testID="home-fleet">
      {shown.map((tile) => (
        <TileView key={tile.key} tile={tile} />
      ))}
    </View>
  );
}

/** The live floor in four numbers; `queue.metrics` frames keep it current (M09). */
export function FloorStrip({ floor }: { floor: FloorKpis }) {
  const styles = useStyles();
  const router = useRouter();
  return (
    <Section
      title="Floor now"
      action={<Button title="Open floor" variant="ghost" onPress={() => router.push('/floor')} />}
    >
      <View style={styles.grid} testID="home-floor">
        <View style={styles.cell}>
          <MetricTile label="Waiting" value={String(floor.waiting)} />
        </View>
        <View style={styles.cell}>
          <MetricTile
            label="Longest wait"
            value={floor.oldest_wait_seconds != null ? formatWait(floor.oldest_wait_seconds) : '—'}
          />
        </View>
        <View style={styles.cell}>
          <MetricTile label="With Kora AI" value={String(floor.ai_live)} ai />
        </View>
        <View style={styles.cell}>
          <MetricTile label="With people" value={String(floor.people_live)} />
        </View>
      </View>
    </Section>
  );
}

const CHANNEL_KIND: Record<string, string> = { voice: 'Phone line', whatsapp_voice: 'WhatsApp calls' };

export function ChannelList({ channels }: { channels: ChannelHealth[] }) {
  const styles = useStyles();
  return (
    <Section title="Channels">
      <View style={styles.group} testID="home-channels">
        {channels.length ? (
          channels
            .slice(0, 5)
            .map((row, index, all) => (
              <ListRow
                key={`${row.kind}-${row.name}`}
                title={row.name}
                subtitle={CHANNEL_KIND[row.kind] ?? enumLabel('channel', row.kind)}
                trailing={<Badge label={HEALTH_WORD[row.health]} tone={HEALTH_TONE[row.health]} />}
                separator={index < all.length - 1}
              />
            ))
        ) : (
          <Text variant="body" color="textMuted" style={styles.empty}>
            No channels are switched on yet. Connect one on the web.
          </Text>
        )}
      </View>
    </Section>
  );
}

/** Admin Home: seats, numbers, integrations (with Retry where the API supports it), recent changes. */
export function WorkspaceHealth({ workspace }: { workspace: Workspace }) {
  const styles = useStyles();
  const router = useRouter();
  const [retrying, setRetrying] = useState<string | null>(null);

  const retry = async (id: string, name: string) => {
    setRetrying(id);
    try {
      const source = await retryIntegration(id);
      toast(
        source.status === 'connected'
          ? { kind: 'success', message: `${name} is connected` }
          : { kind: 'error', message: `${name} still isn't connecting. Check it on the web.` },
      );
    } catch {
      toast({ kind: 'error', message: "Couldn't retry. Try again in a moment." });
    } finally {
      setRetrying(null);
    }
  };

  return (
    <>
      <Section title="Workspace">
        <View style={styles.group} testID="home-workspace">
          <ListRow
            title="Seats"
            subtitle={`${workspace.seats_active} active${workspace.seats_invited ? ` · ${workspace.seats_invited} invited` : ''}`}
            chevron
            onPress={() => router.push('/settings/team')}
          />
          <ListRow title="Phone numbers" subtitle={`${workspace.numbers} active`} separator={false} />
        </View>
      </Section>

      {workspace.integrations?.length ? (
        <Section title="Integrations">
          <View style={styles.group} testID="home-integrations">
            {workspace.integrations.map((row, index, all) => (
              <ListRow
                key={row.id}
                title={row.name}
                // No check yet: the badge alone (a "not checked" line beside "Working" reads as a contradiction).
                subtitle={row.last_checked_at ? `Checked ${timeAgo(row.last_checked_at)}` : undefined}
                trailing={
                  row.health !== 'ok' && row.can_retry ? (
                    <Button
                      title="Retry connection"
                      variant="secondary"
                      loading={retrying === row.id}
                      onPress={() => retry(row.id, row.name)}
                      testID={`retry-${row.id}`}
                    />
                  ) : (
                    <Badge label={HEALTH_WORD[row.health]} tone={HEALTH_TONE[row.health]} />
                  )
                }
                separator={index < all.length - 1}
              />
            ))}
          </View>
        </Section>
      ) : null}

      <Section title="Recent changes">
        <View style={styles.group} testID="home-changes">
          {workspace.recent_changes?.length ? (
            workspace.recent_changes.map((row, index, all) => (
              <ListRow
                key={`${row.at}-${index}`}
                title={row.summary}
                subtitle={`${row.actor} · ${timeAgo(row.at)}`}
                separator={index < all.length - 1}
              />
            ))
          ) : (
            <Text variant="body" color="textMuted" style={styles.empty}>
              Settings changes people make show up here.
            </Text>
          )}
        </View>
      </Section>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  issue: { gap: t.space.sm, padding: t.space.lg },
  issueHead: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.md },
  cell: { flexBasis: '47%', flexGrow: 1 },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
  empty: { padding: t.space.lg },
}));
