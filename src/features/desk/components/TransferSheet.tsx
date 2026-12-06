import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { ApiError } from '@/api';
import { haptic } from '@/lib/haptics';
import { makeStyles, textStyle, useTheme } from '@/theme';
import { Button, Icon, Sheet, SkeletonRow, Text, toast } from '@/ui';

import { transfer, useQueues } from '../api';

/**
 * Transfer to another queue (MOB-SCR-12). With a note it is a warm handover the next agent reads
 * first; without one it is cold. Queue-only on mobile, as on web (M06 §11).
 */
export function TransferSheet({
  visible,
  interactionId,
  currentQueueId,
  onClose,
  onDone,
}: {
  visible: boolean;
  interactionId: string;
  currentQueueId?: string | null;
  onClose: () => void;
  onDone: (queueName: string) => void;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const queues = useQueues(visible);
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const options = (queues.data ?? []).filter((q) => q.id !== currentQueueId);

  async function submit() {
    const queue = options.find((q) => q.id === selected);
    if (!queue) return;
    setBusy(true);
    try {
      await transfer({ interactionId, queueId: queue.id, note });
      haptic.confirm();
      setNote('');
      setSelected(null);
      onDone(queue.name);
    } catch (error) {
      toast({ kind: 'error', message: error instanceof ApiError ? error.message : 'The transfer did not go through.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Transfer" testID="transfer-sheet">
      <View style={styles.body}>
        {queues.isPending ? (
          <SkeletonRow />
        ) : options.length ? (
          <View style={styles.group}>
            {options.map((queue) => {
              const on = queue.id === selected;
              return (
                <Pressable
                  key={queue.id}
                  onPress={() => setSelected(queue.id)}
                  style={styles.option}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  testID={`transfer-queue-${queue.id}`}
                >
                  <Text variant="body" style={styles.flex}>
                    {queue.name}
                  </Text>
                  {on ? <Icon name="check" size={18} color="brand" /> : null}
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Text variant="body" color="textMuted">
            {queues.error ? 'Queues could not be loaded.' : 'There is no other queue to transfer to.'}
          </Text>
        )}
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          placeholder="Note for the next agent (optional)"
          placeholderTextColor={theme.colors.textMuted}
          style={styles.note}
          accessibilityLabel="Handover note"
          testID="transfer-note"
        />
        <Button
          title={note.trim() ? 'Transfer with note' : 'Transfer'}
          onPress={() => void submit()}
          disabled={!selected}
          loading={busy}
          testID="transfer-submit"
        />
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.lg, padding: t.sizes.gutter, paddingBottom: t.space.xxl },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
  option: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, padding: t.space.lg, minHeight: 52 },
  flex: { flex: 1 },
  note: {
    minHeight: 88,
    padding: t.space.md,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.sunken,
    color: t.colors.textPrimary,
    ...textStyle('body'),
    textAlignVertical: 'top',
  },
}));
