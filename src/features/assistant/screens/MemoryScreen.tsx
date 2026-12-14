import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatDate } from '@/core/format';
import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Button, Card, confirmAction, Input, Screen, Text, toast } from '@/ui';

import { deleteMemory, updateMemory, useMemories, type Memory } from '../memories';

const KIND: Record<string, string> = { preference: 'Preference', fact: 'About you', alias: 'Name you use' };

/** Settings → Ask Kora memory (AK11): edit, keep longer or forget what Kora remembers. */
export function MemoryScreen() {
  const styles = useStyles();
  const memories = useMemories();
  return (
    <>
      <Stack.Screen options={{ title: 'Ask Kora memory' }} />
      <Screen query={memories}>
        {(items) => (
          <View style={styles.content} testID="kora-memory-screen">
            <Text variant="footnote" color="textMuted">
              Things you asked Kora to remember. Only you see these. Each is kept for 180 days unless you keep it
              longer.
            </Text>
            {items.length === 0 ? (
              <Text variant="body" testID="kora-memory-empty">
                Nothing yet. In Ask Kora, say “Remember that…”, or say yes when Kora offers to remember something.
              </Text>
            ) : null}
            {items.map((memory) => (
              <MemoryRow key={memory.id} memory={memory} />
            ))}
          </View>
        )}
      </Screen>
    </>
  );
}

function MemoryRow({ memory }: { memory: Memory }) {
  const styles = useStyles();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(memory.text);

  const failed = () => {
    haptic.error();
    toast({ kind: 'error', message: "Couldn't change that memory. Try again." });
  };
  const save = () => {
    updateMemory(memory.id, { text })
      .then(() => {
        haptic.confirm();
        setEditing(false);
      })
      .catch(failed);
  };

  return (
    <Card style={styles.card} testID="kora-memory">
      {editing ? (
        <Input label="Memory" value={text} onChangeText={setText} maxLength={300} autoFocus />
      ) : (
        <Text variant="body">{memory.text}</Text>
      )}
      <Text variant="footnote" color="textMuted">
        {KIND[memory.kind] ?? memory.kind} · kept until {formatDate(memory.expires_at)}
      </Text>
      <View style={styles.actions}>
        {editing ? (
          <>
            <Button title="Save" onPress={save} />
            <Button
              title="Cancel"
              variant="ghost"
              onPress={() => {
                setText(memory.text);
                setEditing(false);
              }}
            />
          </>
        ) : (
          <>
            <Button title="Edit" variant="secondary" onPress={() => setEditing(true)} />
            <Button
              title="Keep longer"
              variant="ghost"
              onPress={() => {
                haptic.selection();
                updateMemory(memory.id, { renew: true }).catch(failed);
              }}
            />
            <Button
              title="Forget"
              variant="ghost"
              onPress={() =>
                confirmAction({
                  title: 'Forget this?',
                  message: memory.text,
                  confirmLabel: 'Forget',
                  onConfirm: () => {
                    haptic.dismiss();
                    deleteMemory(memory.id).catch(failed);
                  },
                })
              }
            />
          </>
        )}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.lg },
  card: { gap: t.space.sm, padding: t.space.lg },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
}));
