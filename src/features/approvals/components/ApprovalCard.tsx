import { Pressable, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { formatMoney } from '@/core/format';
import { maskPII } from '@/core/pii';
import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Badge, ProvenanceLabel, showActions, Text } from '@/ui';

import type { ApprovalSummary } from '../api';
import { actionLine, requesterLine, STATUS_WORD, timeLeft, URGENT_MS } from '../model';

/**
 * MOB-CMP-26 ApprovalCard: the amount first, then what it is, who asked and the time left.
 * When it waits on you: swipe left or long-press to reject without opening it.
 */
export function ApprovalCard({
  approval,
  now,
  onOpen,
  onReject,
}: {
  approval: ApprovalSummary;
  now: number;
  onOpen: () => void;
  onReject: () => void;
}) {
  const styles = useStyles();
  const left = approval.status === 'pending_approval' ? timeLeft(approval.expires_at, now) : null;
  const urgent = approval.expires_at ? Date.parse(approval.expires_at) - now < URGENT_MS : false;
  const decidable = approval.awaiting_me;

  const card = (
    <Pressable
      onPress={onOpen}
      onLongPress={
        decidable
          ? () =>
              showActions({
                title: actionLine(approval),
                actions: [
                  { label: 'Review', onPress: onOpen },
                  { label: 'Reject', onPress: onReject, destructive: true },
                ],
              })
          : undefined
      }
      style={styles.card}
      accessibilityRole="button"
      accessibilityHint={decidable ? 'Opens the approval. Long-press to reject.' : 'Opens the approval'}
      testID={`approval-${approval.id}`}
    >
      <View style={styles.top}>
        <Text variant="title" mono>
          {formatMoney(approval.amount, approval.currency)}
        </Text>
        {left ? (
          <Badge label={left} tone={urgent ? 'critical' : 'neutral'} />
        ) : (
          <Badge label={STATUS_WORD[approval.status] ?? approval.status} />
        )}
      </View>
      <Text variant="body" weight="semibold">
        {actionLine(approval)}
      </Text>
      <View style={styles.meta}>
        <Text variant="footnote" color="textSecondary" numberOfLines={1} style={styles.flex}>
          {[maskPII(approval.customer_name || 'Customer'), `asked by ${requesterLine(approval)}`].join(' · ')}
        </Text>
        {approval.initiated_by === 'ai_agent' ? <ProvenanceLabel kind="ai" /> : null}
      </View>
    </Pressable>
  );

  if (!decidable) return card;
  return (
    <ReanimatedSwipeable
      friction={2}
      rightThreshold={64}
      overshootRight={false}
      onSwipeableOpen={() => {
        haptic.selection();
        onReject();
      }}
      renderRightActions={() => (
        <Pressable style={styles.swipe} onPress={onReject} accessibilityRole="button" accessibilityLabel="Reject">
          <Text variant="footnote" weight="semibold" color="onCritical">
            Reject
          </Text>
        </Pressable>
      )}
    >
      {card}
    </ReanimatedSwipeable>
  );
}

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.colors.surface, borderRadius: t.radius.card, padding: t.space.lg, gap: t.space.xs },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  flex: { flex: 1 },
  swipe: {
    backgroundColor: t.colors.critical,
    justifyContent: 'center',
    paddingHorizontal: t.space.xl,
    borderRadius: t.radius.card,
    marginLeft: t.space.sm,
  },
}));
