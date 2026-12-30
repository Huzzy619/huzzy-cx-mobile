import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { confirmAction, showActions } from '@/ui/actions';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Input, SearchField } from '@/ui/Input';
import { ListRow } from '@/ui/ListRow';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

import { changeThread, deleteThread, useAssistantThreads, useThreadSearch, type AssistantThread } from '../api';
import { useAskStore } from '../askStore';

const UNTITLED = 'New conversation';

function failed() {
  toast({ kind: 'error', message: "Couldn't change that conversation. Try again." });
}

/**
 * The user's Ask Kora conversations (ASK-UX-24), pinned first. Tap opens one; long-press renames, pins or
 * deletes it. Offline the list is the copy saved on the device. Search finds conversations by name or by
 * what was said in them (AK11). `children` go above the chats, so everything shares one scroll.
 */
export function ThreadList({ onPicked, children }: { onPicked: () => void; children?: ReactNode }) {
  const styles = useStyles();
  const threads = useAssistantThreads();
  const current = useAskStore((s) => s.threadId);
  const selectThread = useAskStore((s) => s.selectThread);
  const newThread = useAskStore((s) => s.newThread);
  const [renaming, setRenaming] = useState<AssistantThread | null>(null);
  const [query, setQuery] = useState('');
  const search = useThreadSearch(query);
  const searching = query.trim().length > 0;
  const shown = searching ? search.data : threads.data;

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
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder="Search conversations"
        accessibilityLabel="Search conversations"
        testID="kora-thread-search"
      />
      <ListRow
        title="New conversation"
        onPress={() => {
          newThread();
          onPicked();
        }}
        testID="kora-thread-new"
      />
      {children}
      <Text variant="caption" color="textMuted" accessibilityRole="header" style={styles.heading}>
        Recent chats
      </Text>
      {(shown ?? []).map((thread) => (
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
      {shown && shown.length === 0 ? (
        <Text variant="footnote" color="textMuted">
          {searching ? 'No conversations match.' : 'No conversations yet.'}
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
  heading: { paddingTop: t.space.md },
  rename: { gap: t.space.sm, paddingBottom: t.space.md },
  renameActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: t.space.sm },
}));
