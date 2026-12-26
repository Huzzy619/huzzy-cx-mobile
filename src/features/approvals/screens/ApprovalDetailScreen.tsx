import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { formatDateTime, formatMoney } from '@/core/format';
import { maskPII } from '@/core/pii';
import { roleLabel } from '@/core/roles';
import { usePrivateScreen } from '@/lib/privacy';
import { makeStyles, toneColors, useTheme } from '@/theme';
import { Badge, ListRow, ProvenanceLabel, Screen, Section, Text } from '@/ui';

import { useApproval, type ApprovalDetail } from '../api';
import { DecisionBar } from '../components/DecisionBar';
import { RejectSheet } from '../components/RejectSheet';
import { actionLine, decisionLine, requesterLine, settledBy, STATUS_WORD, timeLeft } from '../model';
import { useDecide } from '../use-decide';

/**
 * MOB-SCR-22 approval detail: what will happen, who asked and why (AI marked as AI), the
 * evidence, the policy and the time left. It updates live if someone else decides first.
 */
export function ApprovalDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useApproval(id);
  usePrivateScreen('approval');
  return (
    <>
      <Stack.Screen options={{ title: 'Approval' }} />
      <Screen query={query} scroll={false}>
        {(approval) => <Detail approval={approval} />}
      </Screen>
    </>
  );
}

function Detail({ approval }: { approval: ApprovalDetail }) {
  const styles = useStyles();
  const theme = useTheme();
  const router = useRouter();
  const now = useNow(30_000);
  const { busy, approve, reject } = useDecide();
  const [rejecting, setRejecting] = useState(false);
  const settled = settledBy(approval);
  const pending = approval.status === 'pending_approval';
  const ai = approval.initiated_by === 'ai_agent';
  const left = pending ? timeLeft(approval.expires_at, now) : null;
  const roles = approval.required_roles.map(roleLabel).join(' and ');
  const settledTone = toneColors(theme.colors, approval.status === 'rejected' ? 'critical' : 'verified');

  return (
    <View style={styles.flex}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <View style={styles.head}>
          {approval.origin === 'ask_kora' ? (
            // A step of someone's Ask Kora plan: the change, no money (AK08).
            <>
              <Text variant="title" testID="approval-change">
                {actionLine(approval)}
              </Text>
              <Text variant="body" color="textSecondary">
                Requested via Ask Kora
              </Text>
            </>
          ) : (
            <>
              <Text variant="display" mono testID="approval-amount">
                {formatMoney(approval.amount, approval.currency)}
              </Text>
              <Text variant="body" color="textSecondary">
                {actionLine(approval)} to {maskPII(approval.customer_name || 'the customer')}
              </Text>
            </>
          )}
          {approval.reference ? (
            <Text variant="footnote" color="textSecondary" selectable testID="approval-reference">
              Reference {approval.reference}
            </Text>
          ) : null}
          <View style={styles.badges}>
            <Badge label={STATUS_WORD[approval.status] ?? approval.status} />
            {left ? <Badge label={left} tone={left === 'Overdue' ? 'critical' : 'neutral'} /> : null}
          </View>
        </View>

        {settled ? (
          <View style={[styles.banner, { backgroundColor: settledTone.bg }]} testID="decided-elsewhere">
            <Text variant="body" weight="semibold" style={{ color: settledTone.fg }}>
              {decisionLine(settled)}
            </Text>
          </View>
        ) : null}

        <Section title="Who asked and why">
          <View style={styles.group}>
            <View style={styles.block}>
              <View style={styles.row}>
                <Text variant="body" weight="semibold">
                  {requesterLine(approval)}
                </Text>
                {ai ? <ProvenanceLabel kind="ai" /> : null}
              </View>
              <Text variant="footnote" color="textSecondary">
                {formatDateTime(approval.created_at)}
              </Text>
              {approval.request_reason ? <Text variant="body">“{approval.request_reason}”</Text> : null}
            </View>
          </View>
        </Section>

        <Section title="Evidence">
          <View style={styles.group}>
            <View style={styles.block}>
              <View style={styles.row}>
                <Text variant="body" weight="semibold" style={styles.flex}>
                  {maskPII(approval.customer_name || 'Customer')}
                </Text>
                <ProvenanceLabel kind={approval.customer_verified ? 'verified' : 'unverified'} />
              </View>
              {approval.conversation_summary ? (
                <>
                  <ProvenanceLabel kind="ai" />
                  <Text variant="body">{approval.conversation_summary}</Text>
                </>
              ) : null}
            </View>
            <ListRow
              title="Open the conversation"
              chevron
              onPress={() => router.push(`/conversations/${approval.interaction_id}`)}
              separator={false}
            />
          </View>
        </Section>

        <Section title="Policy">
          <View style={styles.group}>
            <View style={styles.block}>
              <Text variant="body">Needs {roles || 'an approver'}.</Text>
              <Text variant="footnote" color="textSecondary">
                Policy version {approval.policy_version ?? '—'}
                {approval.expires_at ? ` · decide by ${formatDateTime(approval.expires_at)}` : ''}
              </Text>
            </View>
          </View>
        </Section>

        {approval.decisions.length > 0 ? (
          <Section title="Decisions">
            <View style={styles.group}>
              {approval.decisions.map((decision, i) => (
                <ListRow
                  key={decision.approver_id}
                  title={decisionLine(decision)}
                  subtitle={decision.reason || roleLabel(decision.role)}
                  separator={i < approval.decisions.length - 1}
                />
              ))}
            </View>
          </Section>
        ) : null}

        {pending && !approval.awaiting_me ? (
          <Text variant="footnote" color="textMuted" style={styles.note}>
            {approval.initiator_user_id && approval.decisions.length === 0
              ? `Waiting on ${roles || 'an approver'}.`
              : 'You can review this, but the decision is someone else’s.'}
          </Text>
        ) : null}
      </ScrollView>

      {approval.awaiting_me ? (
        <DecisionBar
          busy={busy?.verb ?? null}
          onApprove={() => void approve(approval)}
          onReject={() => setRejecting(true)}
        />
      ) : null}
      <RejectSheet
        visible={rejecting}
        title={actionLine(approval)}
        busy={busy?.verb === 'reject'}
        onClose={() => setRejecting(false)}
        onReject={async (reason) => {
          if (await reject(approval, reason)) setRejecting(false);
        }}
      />
    </View>
  );
}

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return now;
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  content: { padding: t.sizes.gutter, gap: t.space.xl, paddingBottom: 140 },
  head: { alignItems: 'center', gap: t.space.xs },
  badges: { flexDirection: 'row', gap: t.space.sm, marginTop: t.space.xs },
  banner: { borderRadius: t.radius.card, padding: t.space.md, alignItems: 'center' },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
  block: { padding: t.space.md, gap: t.space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  note: { textAlign: 'center' },
}));
