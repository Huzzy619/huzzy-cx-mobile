import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { config } from '@/lib/config';
import { usePersona, useSession } from '@/stores/session';
import { makeStyles } from '@/theme';
import { Button, Card, ListRow, Screen, Section, SegmentedControl, Text } from '@/ui';

import { greeting, homeActions, hrefFor, type HomeAction } from '../actions';
import { useHome, type Home, type Period } from '../api';
import { ChannelList, FleetTiles, FloorStrip, TopIssueCard, WorkspaceHealth } from '../components/HomeParts';
import { InsightsStrip } from '@/features/insights';
import { PERIODS } from '../model';
import { usePageContext } from '@/features/assistant';

/**
 * MOB-SCR-30/31 (M11). Owner: is the AI fleet healthy and what does it cost, in one glance, with
 * the top issue first. Admin: is the workspace set up and working. One request either way.
 */
export function HomeScreen() {
  const styles = useStyles();
  const [period, setPeriod] = useState<Period>('today');
  const home = useHome(period);
  usePageContext('home', { visible: { period } });

  return (
    <Screen query={home}>
      {(data) => (
        <View style={styles.content}>
          <Hello />
          <SegmentedControl segments={PERIODS} value={period} onChange={setPeriod} />
          <TopIssueCard issue={data.top_issue} />
          {data.fleet ? <InsightsStrip /> : null}
          {data.fleet ? <FleetTiles fleet={data.fleet} credits={data.credits} /> : null}
          {data.floor ? <FloorStrip floor={data.floor} /> : null}
          <Approvals count={data.approvals_pending} />
          {data.workspace ? <WorkspaceHealth workspace={data.workspace} /> : null}
          <ChannelList channels={data.channels ?? []} />
          <More data={data} />
        </View>
      )}
    </Screen>
  );
}

function Hello() {
  const styles = useStyles();
  const principal = useSession((s) => s.principal);
  const firstName = principal?.name.split(' ')[0];
  const hello = greeting(new Date().getHours());
  return (
    <View style={styles.hello}>
      <Text variant="title">{firstName ? `${hello}, ${firstName}` : hello}</Text>
      {principal?.organisationName ? (
        <Text variant="footnote" color="textMuted">
          {principal.organisationName}
        </Text>
      ) : null}
    </View>
  );
}

function Approvals({ count }: { count: number | null | undefined }) {
  const styles = useStyles();
  const router = useRouter();
  if (count == null) return null;
  return (
    <View style={styles.group}>
      <ListRow
        title="Approvals waiting"
        subtitle={count ? `${count} to decide` : 'None right now'}
        chevron
        separator={false}
        onPress={() => router.push('/approvals')}
        testID="home-approvals"
      />
    </View>
  );
}

/** Everything else the persona can open from Home: app screens first, then the web. */
function More({ data }: { data: Home }) {
  const styles = useStyles();
  const router = useRouter();
  const persona = usePersona();
  const actions = homeActions(persona);
  const go = (action: HomeAction) => router.push(hrefFor(action.target, config.webBaseUrl) as Href);
  const links: { title: string; path: Href; show: boolean }[] = [
    { title: 'Reports', path: '/reports', show: Boolean(data.fleet) },
    { title: 'Voice agents', path: '/agents', show: true },
    { title: 'Campaigns', path: '/campaigns', show: true },
    { title: 'Team', path: '/settings/team', show: persona === 'owner' },
    { title: 'Billing', path: '/settings/billing', show: Boolean(data.credits) },
  ];
  const shown = links.filter((link) => link.show);
  return (
    <>
      <Section title="More">
        <View style={styles.group}>
          {shown.map((link, index) => (
            <ListRow
              key={link.title}
              title={link.title}
              chevron
              separator={index < shown.length - 1}
              onPress={() => router.push(link.path)}
              testID={`home-link-${link.title.toLowerCase().replace(' ', '-')}`}
            />
          ))}
        </View>
      </Section>
      {actions ? (
        <Card style={styles.actions} testID="home-actions">
          <Button title={actions.primary.label} onPress={() => go(actions.primary)} testID="home-primary" />
          {actions.secondary ? (
            <Button
              title={actions.secondary.label}
              variant="secondary"
              onPress={() => go(actions.secondary as HomeAction)}
              testID="home-secondary"
            />
          ) : null}
        </Card>
      ) : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.xxl },
  hello: { gap: t.space.xxs },
  actions: { gap: t.space.sm },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
}));
