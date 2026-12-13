import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { makeStyles } from '@/theme';
import { Screen, Section, SegmentedControl } from '@/ui';

import { useApprovals, type ApprovalSummary } from '../api';
import { ApprovalCard } from '../components/ApprovalCard';
import { RejectSheet } from '../components/RejectSheet';
import { actionLine, groupPending } from '../model';
import { useDecide } from '../use-decide';

type Tab = 'pending' | 'decided';

/** MOB-SCR-22 Approvals inbox: what needs you first, soonest deadline first. */
export function ApprovalsScreen() {
  const [tab, setTab] = useState<Tab>('pending');
  const query = useApprovals(tab);
  const styles = useStyles();

  // One scroll view under the transparent header, so the tabs sit below it (not under the status bar)
  // and stay reachable when a tab is empty.
  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      testID="approvals-screen"
    >
      <View>
        <SegmentedControl
          segments={[
            { value: 'pending', label: 'Waiting' },
            { value: 'decided', label: 'Decided' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      <Screen
        query={query}
        scroll={false}
        isEmpty={(rows) => rows.length === 0}
        empty={
          tab === 'pending'
            ? { title: 'Nothing to approve', body: 'New requests appear here and on your lock screen.' }
            : { title: 'No decisions yet' }
        }
      >
        {(rows) => <ApprovalList rows={rows} tab={tab} />}
      </Screen>
    </ScrollView>
  );
}

function ApprovalList({ rows, tab }: { rows: ApprovalSummary[]; tab: Tab }) {
  const styles = useStyles();
  const router = useRouter();
  const now = useNow(30_000);
  const { busy, reject } = useDecide();
  const [rejecting, setRejecting] = useState<ApprovalSummary | null>(null);
  const groups = tab === 'pending' ? groupPending(rows) : { needsYou: [], others: rows };

  const card = (approval: ApprovalSummary) => (
    <ApprovalCard
      key={approval.id}
      approval={approval}
      now={now}
      onOpen={() => router.push(`/approvals/${approval.id}`)}
      onReject={() => setRejecting(approval)}
    />
  );

  return (
    <View style={styles.list}>
      {groups.needsYou.length > 0 ? (
        <Section title="Needs you">
          <View style={styles.cards}>{groups.needsYou.map(card)}</View>
        </Section>
      ) : null}
      {groups.others.length > 0 ? (
        <Section title={tab === 'pending' ? 'Waiting on others' : undefined}>
          <View style={styles.cards}>{groups.others.map(card)}</View>
        </Section>
      ) : null}
      <RejectSheet
        visible={rejecting !== null}
        title={rejecting ? actionLine(rejecting) : ''}
        busy={busy?.verb === 'reject'}
        onClose={() => setRejecting(null)}
        onReject={async (reason) => {
          if (rejecting && (await reject(rejecting, reason))) setRejecting(null);
        }}
      />
    </View>
  );
}

/** Re-render every `ms` so "time left" keeps counting down. */
function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return now;
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.canvas },
  content: { padding: t.sizes.gutter, gap: t.space.xl, paddingBottom: t.space.huge },
  list: { gap: t.space.xl },
  cards: { gap: t.space.sm },
}));
