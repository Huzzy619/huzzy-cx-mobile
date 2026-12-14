import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Input } from '@/ui/Input';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

import {
  PLAN_STATUS_LABEL,
  type Plan,
  type PlanDecision,
  type PlanStep,
  SETTLED,
  STEP_STATUS_TEXT,
  editStep,
  errorText,
  loadPlan,
  refreshPlan,
  stopPlan,
  usePlanStore,
} from '../plan';
import { track } from '../track';

/**
 * The plan card (AK07, ASK-PLAN-UX-60). Inline in the conversation: the plan's steps, approve and
 * reject. "Review plan" opens a full sheet where each step can be left out or edited (only the fields
 * its tool allows). Once approved, the card ticks through the steps live, with Stop while steps wait.
 */

/** The plan as the store has it, loaded once so an older pause shows the latest revision. */
export function usePlan(planId: string, initial?: Plan): Plan | undefined {
  const plan = usePlanStore((state) => state.plans[planId]);
  useEffect(() => {
    if (initial) usePlanStore.getState().put(initial);
    void loadPlan(planId).catch(() => undefined);
  }, [planId, initial]);
  return plan ?? initial;
}

/** "2026-12-14 15:00" in the phone's time zone, and back. */
export function toLocalText(value: unknown): string {
  if (typeof value !== 'string') return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromLocalText(text: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number);
  const date = new Date(y, mo - 1, d, h, mi);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function StepEditor({ plan, step, onDone }: { plan: Plan; step: PlanStep; onDone: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      step.editable.map((field) => [
        field.name,
        field.type === 'datetime' ? toLocalText(field.value) : String(field.value ?? ''),
      ]),
    ),
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const changes: Record<string, unknown> = {};
    for (const field of step.editable) {
      const value = values[field.name] ?? '';
      if (field.type === 'datetime') {
        const iso = fromLocalText(value);
        if (!iso) {
          setError(`${field.label}: use the form 2026-12-14 15:00.`);
          return;
        }
        changes[field.name] = iso;
      } else changes[field.name] = value;
    }
    setSaving(true);
    setError('');
    try {
      await editStep(plan, step.index, { changes });
      track('assistant_plan_step_edited', { tool: step.tool });
      void haptic.selection();
      onDone();
    } catch (failure) {
      setError(errorText(failure, "Couldn't save that change."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ gap: 8 }} testID="kora-plan-step-editor">
      {step.editable.map((field) => (
        <Input
          key={field.name}
          label={field.label}
          value={values[field.name]}
          multiline={field.type === 'longtext'}
          hint={field.type === 'datetime' ? 'Like 2026-12-14 15:00' : undefined}
          onChangeText={(text) => setValues((current) => ({ ...current, [field.name]: text }))}
          testID={`kora-plan-field-${field.name}`}
        />
      ))}
      {error ? (
        <Text variant="footnote" color="critical">
          {error}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
        <Button title="Cancel" variant="ghost" onPress={onDone} disabled={saving} />
        <Button title="Save" onPress={() => void save()} loading={saving} testID="kora-plan-step-save" />
      </View>
    </View>
  );
}

function StepRow({ plan, step, editable }: { plan: Plan; step: PlanStep; editable: boolean }) {
  const styles = useStyles();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const status = plan.status === 'awaiting_user' ? null : STEP_STATUS_TEXT[step.status];

  const include = async (included: boolean) => {
    setError('');
    void haptic.selection();
    try {
      await editStep(plan, step.index, { included });
    } catch (failure) {
      setError(errorText(failure, "Couldn't change that step."));
    }
  };

  return (
    <View style={[styles.step, !step.included && styles.left]} testID="kora-plan-step">
      <View style={styles.stepHead}>
        <View style={styles.stepText}>
          <Text variant="body" weight="medium">{`${step.index + 1}. ${step.description}`}</Text>
          {step.before ? (
            <Text variant="footnote" color="textMuted">{`Before: ${step.before} → After: ${step.after}`}</Text>
          ) : step.after ? (
            <Text variant="footnote" color="textMuted">{`“${step.after}”`}</Text>
          ) : null}
          {step.status === 'blocked' ? (
            <Text variant="footnote" color="critical" testID="kora-plan-step-blocked">
              {step.blocked_reason}
            </Text>
          ) : null}
          {status ? (
            <Text variant="footnote" color="textMuted" testID={`kora-plan-step-status-${step.status}`}>
              {status}
            </Text>
          ) : null}
          {step.error_text ? (
            <Text variant="footnote" color="critical">
              {step.error_text}
            </Text>
          ) : null}
        </View>
        {editable ? (
          <Switch
            value={step.included}
            onValueChange={(value) => void include(value)}
            accessibilityLabel={`Include step ${step.index + 1}`}
            testID={`kora-plan-include-${step.index}`}
          />
        ) : null}
      </View>
      {editable && step.editable.length && !editing ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit step ${step.index + 1}`}
          onPress={() => setEditing(true)}
          testID={`kora-plan-edit-${step.index}`}
        >
          <Text variant="footnote" color="brandText">
            Edit
          </Text>
        </Pressable>
      ) : null}
      {editing ? <StepEditor plan={plan} step={step} onDone={() => setEditing(false)} /> : null}
      {error ? (
        <Text variant="footnote" color="critical">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function PlanCard({
  planId,
  initial,
  pauseError,
  onDecide,
}: {
  planId: string;
  initial?: Plan;
  pauseError?: string;
  /** Present while the conversation is paused on this plan. */
  onDecide?: (decision: PlanDecision) => void;
}) {
  const styles = useStyles();
  const plan = usePlan(planId, initial);
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Set at once, so a second tap before the next render cannot send a second decision.
  const sent = useRef(false);

  if (!plan) return null;
  const waiting = plan.status === 'awaiting_user' && !!onDecide;
  const included = plan.steps.filter((step) => step.included);
  const blocked = included.some((step) => step.status === 'blocked');
  const pending = plan.steps.some((step) => step.status === 'pending');
  const done = plan.steps.filter((step) => step.status === 'succeeded').length;

  const decide = (decision: PlanDecision['decision']) => {
    if (sent.current || !onDecide) return;
    sent.current = true;
    setReviewing(false);
    track(decision === 'approve' ? 'assistant_plan_approved' : 'assistant_plan_rejected', { steps: included.length });
    onDecide({ decision, plan_id: plan.id, revision: plan.revision });
  };

  const act = async (work: () => Promise<unknown>, fallback: string) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (failure) {
      setError(errorText(failure, fallback));
    } finally {
      setBusy(false);
    }
  };

  const approveTitle = `Approve and run ${included.length} ${included.length === 1 ? 'step' : 'steps'}`;
  const decisions = waiting ? (
    plan.expired ? (
      <Button
        title="Refresh plan"
        onPress={() => void act(() => refreshPlan(plan), "Couldn't refresh the plan.")}
        loading={busy}
        testID="kora-plan-refresh"
      />
    ) : (
      <View style={styles.actions}>
        <Button
          title="Reject"
          variant="secondary"
          disabled={busy}
          onPress={() => decide('reject')}
          testID="kora-plan-reject"
        />
        <Button
          title={approveTitle}
          confirm
          disabled={busy || blocked || !included.length}
          onPress={() => decide('approve')}
          testID="kora-plan-approve"
        />
      </View>
    )
  ) : null;

  return (
    <Card style={styles.card} testID="kora-plan-card">
      <View style={styles.header}>
        <View style={styles.stepText}>
          <Text variant="caption" color="textMuted">
            Plan
          </Text>
          <Text variant="title">{plan.title}</Text>
        </View>
        <Badge label={plan.expired ? 'Expired' : (PLAN_STATUS_LABEL[plan.status] ?? plan.status)} />
      </View>
      {plan.steps.map((step) => (
        <View key={step.index} style={styles.summaryRow}>
          {step.status === 'succeeded' ? (
            <Icon name="check" size={14} color="verified" />
          ) : step.status === 'failed' ? (
            <Icon name="error" size={14} color="critical" />
          ) : null}
          <Text variant="footnote" style={styles.stepText} testID="kora-plan-summary-step">
            {`${step.index + 1}. ${step.description}${step.included ? '' : ' (left out)'}`}
          </Text>
        </View>
      ))}
      {SETTLED.has(plan.status) && plan.status !== 'rejected' ? (
        <Text variant="body" testID="kora-plan-summary">{`${done} of ${included.length} steps done.`}</Text>
      ) : null}
      {error || pauseError ? (
        <Text variant="footnote" color="critical" accessibilityRole="alert">
          {error || pauseError}
        </Text>
      ) : null}
      {waiting ? (
        <Button title="Review plan" variant="ghost" onPress={() => setReviewing(true)} testID="kora-plan-review" />
      ) : null}
      {decisions}
      {plan.status === 'running' && pending ? (
        <Button
          title="Stop"
          variant="secondary"
          loading={busy}
          onPress={() => void act(() => stopPlan(plan), "Couldn't stop the plan.")}
          testID="kora-plan-stop"
        />
      ) : null}
      {/* Mounted only while open: the review sheet is heavy and rarely used. */}
      {reviewing ? (
        <Sheet visible={reviewing} onClose={() => setReviewing(false)} title={plan.title} testID="kora-plan-sheet">
          <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
            {plan.rationale ? <Text variant="body" color="textMuted">{`Why: ${plan.rationale}`}</Text> : null}
            {plan.steps.map((step) => (
              <StepRow key={step.index} plan={plan} step={step} editable={waiting && !plan.expired} />
            ))}
            {decisions}
          </ScrollView>
        </Sheet>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.sm, padding: t.space.md },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: t.space.sm },
  sheet: { gap: t.space.md, padding: t.space.md },
  step: { gap: t.space.xs },
  stepHead: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm },
  stepText: { flex: 1, gap: 2 },
  left: { opacity: 0.6 },
}));
