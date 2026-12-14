import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { confirmAction, showActions } from '@/ui/actions';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Input } from '@/ui/Input';
import { ListRow } from '@/ui/ListRow';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

import { changeThread, deleteThread, useAssistantThreads, type AssistantThread } from '../api';
import { useAskStore } from '../askStore';

const UNTITLED = 'New conversation';

function failed() {
  toast({ kind: 'error', message: "Couldn't change that conversation. Try again." });
}

/**
 * The user's Ask Kora conversations (ASK-UX-24), pinned first. Tap opens one; long-press renames, pins or
 * deletes it. Offline the list is the copy saved on the device.
 */
export function ThreadList({ onPicked }: { onPicked: () => void }) {
  const styles = useStyles();
  const threads = useAssistantThreads();
  const current = useAskStore((s) => s.threadId);
  const selectThread = useAskStore((s) => s.selectThread);
  const newThread = useAskStore((s) => s.newThread);
  const [renaming, setRenaming] = useState<AssistantThread | null>(null);

  const options = (thread: AssistantThread) => {
    haptic.selection();
    const title = thread.title || UNTITLED;
    showActions({
      title,
      actions: [
        { label: 'Rename', onPress: () => setRenaming(thread) },
        {
          label: thread.pinned ? 'Unpin' : 'Pin',
          onPress: () => void changeThread(thread.id, { pinned: !thread.pinned }).catch(failed),
        },
        {
          label: 'Delete',
          destructive: true,
          onPress: () =>
            confirmAction({
              title: `Delete “${title}”?`,
              message: "This can't be undone.",
              confirmLabel: 'Delete',
              onConfirm: () => {
                deleteThread(thread.id)
                  .then(() => {
                    if (thread.id === current) newThread();
                  })
                  .catch(failed);
              },
            }),
        },
      ],
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" testID="kora-threads">
      {renaming ? <RenameField thread={renaming} onDone={() => setRenaming(null)} /> : null}
      <ListRow
        title="New conversation"
        onPress={() => {
          newThread();
          onPicked();
        }}
        testID="kora-thread-new"
      />
      {(threads.data ?? []).map((thread) => (
        <ListRow
          key={thread.id}
          title={thread.title || UNTITLED}
          subtitle={thread.id === current ? 'Open' : undefined}
          trailing={thread.pinned ? <Badge label="Pinned" /> : undefined}
          onPress={() => {
            selectThread(thread.id);
            onPicked();
          }}
          onLongPress={() => options(thread)}
          accessibilityHint="Opens the conversation. Long-press to rename, pin or delete."
          testID={`kora-thread-${thread.id}`}
        />
      ))}
      {threads.data && threads.data.length === 0 ? (
        <Text variant="footnote" color="textMuted">
          No conversations yet.
        </Text>
      ) : null}
    </ScrollView>
  );
}

function RenameField({ thread, onDone }: { thread: AssistantThread; onDone: () => void }) {
  const styles = useStyles();
  const [name, setName] = useState(thread.title);
  const save = () => {
    const next = name.trim();
    if (next && next !== thread.title) changeThread(thread.id, { title: next }).catch(failed);
    onDone();
  };
  return (
    <View style={styles.rename}>
      <Input
        label="Conversation name"
        value={name}
        onChangeText={setName}
        autoFocus
        maxLength={200}
        onSubmitEditing={save}
      />
      <View style={styles.renameActions}>
        <Button title="Cancel" variant="ghost" onPress={onDone} />
        <Button title="Save" onPress={save} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.space.lg, gap: t.space.xs },
  rename: { gap: t.space.sm, paddingBottom: t.space.md },
  renameActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: t.space.sm },
}));
