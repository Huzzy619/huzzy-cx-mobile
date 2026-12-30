import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { makeStyles } from '@/theme';
import { Badge } from '@/ui/Badge';
import { ListRow } from '@/ui/ListRow';
import { Text } from '@/ui/Text';

import { useAskStore } from '../askStore';
import { PLAN_STATUS_LABEL, loadPlans, usePlanStore } from '../plan';

/** "My plans" (ASK-PLAN-UX-50): the plans Ask Kora drafted for you. Closed until you tap it; a plan opens its conversation. */
export function MyPlans({ onPicked }: { onPicked?: () => void }) {
  const styles = useStyles();
  const selectThread = useAskStore((state) => state.selectThread);
  const plans = usePlanStore((state) => state.plans);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    loadPlans()
      .catch(() => undefined)
      .finally(() => setLoaded(true));
  }, []);

  const shown = Object.values(plans)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 20);

  return (
    <View style={styles.root} testID="kora-my-plans">
      <ListRow title="My plans" onPress={() => setOpen((value) => !value)} testID="kora-my-plans-open" />
      {open && loaded && !shown.length ? (
        <Text variant="footnote" color="textMuted">
          No plans yet.
        </Text>
      ) : null}
      {(open ? shown : []).map((plan) => (
        <Pressable
          key={plan.id}
          accessibilityRole="button"
          onPress={() => {
            selectThread(plan.thread_id);
            onPicked?.();
          }}
          style={styles.row}
          testID="kora-my-plan"
        >
          <Text variant="body" numberOfLines={2} style={styles.title}>
            {plan.title}
          </Text>
          <Badge label={plan.expired ? 'Expired' : (PLAN_STATUS_LABEL[plan.status] ?? plan.status)} />
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.xs },
  title: { flex: 1 },
}));
