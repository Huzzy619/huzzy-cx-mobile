import { useRef, useState } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

import type { PlanDecision, PlanInterrupt } from '../plan';

export function PlanCard({ plan, onDecide }: { plan: PlanInterrupt; onDecide: (decision: PlanDecision) => void }) {
  const styles = useStyles();
  const [decided, setDecided] = useState<PlanDecision['decision'] | null>(null);
  // Set at once, so a second tap before the next render cannot send a second decision.
  const sent = useRef(false);
  const decide = (decision: PlanDecision['decision']) => {
    if (sent.current) return;
    sent.current = true;
    setDecided(decision);
    onDecide({ decision, plan_id: plan.plan_id, revision: plan.revision });
  };

  return (
    <Card style={styles.card} testID="kora-plan-card">
      <View>
        <Text variant="caption" color="textMuted">
          Plan for your approval
        </Text>
        <Text variant="title">{plan.title}</Text>
      </View>
      {plan.steps.map((step, index) => (
        <Text key={index} variant="body">{`${index + 1}. ${step}`}</Text>
      ))}
      <View style={styles.actions}>
        <Button
          title="Reject"
          variant="secondary"
          disabled={decided !== null}
          onPress={() => decide('reject')}
          testID="kora-plan-reject"
        />
        <Button
          title={decided === 'approve' ? 'Approved' : 'Approve'}
          confirm
          disabled={decided !== null}
          onPress={() => decide('approve')}
          testID="kora-plan-approve"
        />
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.sm, padding: t.space.md },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: t.space.sm },
}));
