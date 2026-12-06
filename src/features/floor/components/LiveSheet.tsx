import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { enumLabel } from '@/core/labels';
import { MODE_LABEL, type InterventionMode } from '@/core/interventions';
import { maskPII } from '@/core/pii';
import { joinAsSupervisor } from '@/features/calling';
import { makeStyles } from '@/theme';
import { Button, confirmAction, Sheet, Text, toast } from '@/ui';

import { useTakeOver, type FloorLive } from '../api';

/**
 * MOB-SCR-20 live conversation sheet. A call can be joined in any mode (Whisper needs a person
 * on it); a digital conversation can be taken over, which makes it the supervisor's own.
 */
export function LiveSheet({ row, onClose }: { row: FloorLive | null; onClose: () => void }) {
  const styles = useStyles();
  const router = useRouter();
  const takeOver = useTakeOver();
  const [joining, setJoining] = useState<InterventionMode | null>(null);

  if (!row) return null;
  const label = maskPII(row.customer ?? 'Customer');
  const voice = row.channel === 'voice';

  const join = async (mode: InterventionMode) => {
    setJoining(mode);
    const result = await joinAsSupervisor({ interactionId: row.interaction_id, label: row.customer ?? '' }, mode);
    setJoining(null);
    if (result.ok) onClose();
    else toast({ kind: 'error', message: result.error });
  };

  const confirmTakeover = (onConfirm: () => void) =>
    confirmAction({
      title: voice ? 'Take over this call?' : 'Take over this conversation?',
      message: voice
        ? 'The agent leaves the call and it becomes yours.'
        : 'It moves to you, and you reply from the Desk.',
      confirmLabel: 'Take over',
      destructive: true,
      onConfirm,
    });

  const takeOverDigital = () =>
    takeOver.mutate(row.interaction_id, {
      onSuccess: () => {
        onClose();
        router.push(`/conversations/${row.interaction_id}/thread`);
      },
      onError: () => toast({ kind: 'error', message: 'Couldn’t take over. Try again.' }),
    });

  return (
    <Sheet visible onClose={onClose} title={label} testID="live-sheet">
      <Text variant="footnote" color="textSecondary">
        {[enumLabel('channel', row.channel), row.queue, row.agent_name ?? (row.handled_by === 'ai' ? 'Kora AI' : null)]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <View style={styles.actions}>
        {voice ? (
          (['monitor', 'whisper', 'barge'] as const).map((mode) => (
            <Button
              key={mode}
              title={MODE_LABEL[mode]}
              variant={mode === 'monitor' ? 'primary' : 'secondary'}
              disabled={joining !== null || (mode === 'whisper' && row.handled_by !== 'person')}
              loading={joining === mode}
              onPress={() => void join(mode)}
              testID={`join-${mode}`}
            />
          ))
        ) : (
          <Button
            title="Open conversation"
            variant="secondary"
            onPress={() => {
              onClose();
              router.push(`/conversations/${row.interaction_id}`);
            }}
          />
        )}
        <Button
          title="Take over"
          variant="critical"
          disabled={joining !== null || takeOver.isPending}
          loading={joining === 'takeover' || takeOver.isPending}
          onPress={() => confirmTakeover(() => (voice ? void join('takeover') : takeOverDigital()))}
          testID="take-over"
        />
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  actions: { gap: t.space.sm, marginTop: t.space.md },
}));
