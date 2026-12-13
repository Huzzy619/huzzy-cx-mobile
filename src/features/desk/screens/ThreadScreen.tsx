import { FlashList } from '@shopify/flash-list';
import * as Crypto from 'expo-crypto';
import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api';
import { enumLabel } from '@/core/labels';
import { useConversation } from '@/features/conversations';
import { usePrivateScreen } from '@/lib/privacy';
import { makeStyles } from '@/theme';
import { Badge, EmptyState, IconButton, showActions, SkeletonRow, Text, toast } from '@/ui';

import { sendMessage, uploadAttachment, useThread, type SendVars, type ThreadMessage } from '../api';
import { Composer, type Outgoing } from '../components/Composer';
import { MessageBubble, type Bubble } from '../components/MessageBubble';
import { TransferSheet } from '../components/TransferSheet';
import { useDraft } from '../drafts';
import { composerMode, windowLabel } from '../model';

const QUICK_REPLIES = ['Thanks for waiting.', 'Let me check that for you.', 'Is there anything else I can help with?'];
const CLOSED = new Set(['ended', 'completed', 'wrap_up', 'processing', 'abandoned', 'failed']);

type Pending = { vars: SendVars; file?: Outgoing['file']; failed: boolean };

/**
 * MOB-SCR-12 digital thread: context header, the 24-hour window, bubbles with delivery state,
 * composer (text, templates, photo/PDF), transfer and wrap-up. Screenshots blocked (FLAG_SECURE).
 *
 * On a tablet the Desk shows it as its right-hand pane (M13): `pane` replaces the navigation
 * header with an inline one, and leaving (after a transfer) closes the pane instead of going back.
 */
export function ThreadScreen({ interactionId, pane }: { interactionId: string; pane?: { onClose: () => void } }) {
  usePrivateScreen(`thread-${interactionId}`);
  const styles = useStyles();
  const router = useRouter();
  // Standard (non-large) navigation bar under the status bar.
  const headerHeight = useSafeAreaInsets().top + 44;
  const thread = useThread(interactionId);
  const interaction = useConversation(interactionId);
  const draft = useDraft<string>('reply', interactionId, '');
  const [pending, setPending] = useState<Pending[]>([]);
  // What this screen sent, by server id: a failed message comes back without its file or template.
  const sent = useRef(new Map<string, Outgoing>());
  const [transferOpen, setTransferOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const data = thread.data;
  const info = interaction.data;
  const closed = info ? CLOSED.has(info.status) : false;
  const window = windowLabel(data, now);
  const mode = composerMode(data);

  // Server messages first, then this phone's unsent ones (dropped once the server has them).
  const rows = useMemo<Bubble[]>(() => {
    const server: Bubble[] = data?.messages ?? [];
    const local: Bubble[] = pending.map((p) => ({
      id: p.vars.localId,
      body: p.vars.body || (p.vars.templateName ? `Template: ${p.vars.templateName.replace(/_/g, ' ')}` : ''),
      direction: 'outbound',
      status: p.failed ? 'failed' : 'queued',
      created_at: null,
      attachments: p.file
        ? [
            {
              id: p.vars.localId,
              kind: p.file.mimeType.startsWith('image/') ? 'image' : 'document',
              filename: p.file.name,
            },
          ]
        : [],
      error: p.failed ? 'Not sent. Check your connection.' : null,
      local: true,
    })) as Bubble[];
    return [...server, ...local];
  }, [data, pending]);

  const deliver = useCallback(
    async (entry: Pending) => {
      setPending((list) => list.map((p) => (p.vars.localId === entry.vars.localId ? { ...p, failed: false } : p)));
      try {
        // The upload is kept for an hour server side, so a retry reuses it.
        if (entry.file && !entry.vars.uploadId) {
          entry.vars.uploadId = (await uploadAttachment(interactionId, entry.file)).upload_id;
        }
        const { message_id } = await sendMessage(entry.vars);
        const { body, templateName } = entry.vars;
        sent.current.set(message_id, { body, templateName, file: entry.file });
        await thread.refetch();
        setPending((list) => list.filter((p) => p.vars.localId !== entry.vars.localId));
      } catch (error) {
        setPending((list) => list.map((p) => (p.vars.localId === entry.vars.localId ? { ...p, failed: true } : p)));
        if (error instanceof ApiError && error.status < 500) toast({ kind: 'error', message: error.message });
      }
    },
    [interactionId, thread],
  );

  const queue = useCallback(
    (outgoing: Outgoing, localId: string) => {
      const entry: Pending = {
        vars: { interactionId, body: outgoing.body, templateName: outgoing.templateName ?? null, localId },
        file: outgoing.file ?? null,
        failed: false,
      };
      setPending((list) => [...list, entry]);
      void deliver(entry);
    },
    [interactionId, deliver],
  );

  /** From the composer: a typed message or file also empties the reply box. */
  const send = useCallback(
    (outgoing: Outgoing) => {
      if (!outgoing.templateName) void draft.clear();
      queue(outgoing, `local-${Crypto.randomUUID()}`);
    },
    [queue, draft],
  );

  const retry = useCallback(
    (message: Bubble) => {
      // One resend per failed server message at a time, so a second tap can't send it twice.
      const retryId = `retry-${message.id}`;
      const local = pending.find((p) => p.vars.localId === message.id || p.vars.localId === retryId);
      // A local failure resends with the same key; a provider failure is sent again as new.
      if (!local) queue(sent.current.get(message.id) ?? { body: message.body }, retryId);
      else if (local.failed) void deliver(local);
    },
    [pending, deliver, queue],
  );

  function more() {
    showActions({
      actions: [
        ...(info?.capabilities.transfer !== false && !closed
          ? [{ label: 'Transfer', onPress: () => setTransferOpen(true) }]
          : []),
        { label: 'Conversation details', onPress: () => router.push(`/conversations/${interactionId}`) },
      ],
    });
  }

  if (thread.error instanceof ApiError && thread.error.status === 403) {
    return (
      <EmptyState icon="lock" title="Not available to your role" body="This conversation belongs to another agent." />
    );
  }

  const title = info?.customer?.display_name || 'Conversation';
  const headerActions = (
    <View style={styles.headerActions}>
      <Pressable
        onPress={() => router.push(`/wrap-up/${interactionId}`)}
        accessibilityRole="button"
        hitSlop={8}
        testID="thread-wrap-up"
      >
        <Text variant="body" color="brandText" weight="medium">
          Wrap up
        </Text>
      </Pressable>
      <IconButton icon="more" accessibilityLabel="More actions" onPress={more} testID="thread-more" />
    </View>
  );

  return (
    <>
      {pane ? (
        <View style={styles.paneHeader}>
          <Text variant="bodyLg" weight="semibold" numberOfLines={1} style={styles.flex} accessibilityRole="header">
            {title}
          </Text>
          {headerActions}
        </View>
      ) : (
        <Stack.Screen options={{ title, headerRight: () => headerActions }} />
      )}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={headerHeight}
      >
        <View style={styles.context}>
          <Text variant="footnote" color="textSecondary" style={styles.flex} numberOfLines={1}>
            {[info ? enumLabel('channel', info.channel) : null, info?.queue?.name].filter(Boolean).join(' · ')}
          </Text>
          {info?.is_simulation ? <Badge label="Test" tone="info" /> : null}
          {window ? <Badge label={window.text} tone={window.urgent ? 'degraded' : 'neutral'} /> : null}
        </View>
        {!data ? (
          <View style={styles.flex}>
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : (
          <FlashList
            data={rows}
            keyExtractor={(row) => row.id}
            renderItem={({ item }) => <MessageBubble message={item} interactionId={interactionId} onRetry={retry} />}
            maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: 0.2 }}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <Text variant="body" color="textMuted" style={styles.empty}>
                No messages yet.
              </Text>
            }
          />
        )}
        {closed ? (
          <Pressable
            onPress={() => router.push(`/wrap-up/${interactionId}`)}
            style={styles.closed}
            accessibilityRole="button"
          >
            <Text variant="body" weight="medium">
              This conversation has ended
            </Text>
            <Text variant="footnote" color="brandText">
              Wrap up
            </Text>
          </Pressable>
        ) : data && !data.messaging ? (
          <View style={styles.closed}>
            <Text variant="footnote" color="textMuted">
              {"Replies aren't available on this channel."}
            </Text>
          </View>
        ) : (
          <Composer
            mode={mode}
            draft={draft.value}
            onDraft={draft.update}
            templates={data?.templates ?? []}
            quickReplies={QUICK_REPLIES}
            sending={false}
            onSend={send}
          />
        )}
      </KeyboardAvoidingView>
      <TransferSheet
        visible={transferOpen}
        interactionId={interactionId}
        currentQueueId={info?.queue?.id}
        onClose={() => setTransferOpen(false)}
        onDone={(queue) => {
          setTransferOpen(false);
          toast({ kind: 'success', message: `Transferred to ${queue}` });
          if (pane) pane.onClose();
          else router.back();
        }}
      />
    </>
  );
}

export type { ThreadMessage };

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  paneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    paddingHorizontal: t.sizes.gutter,
    paddingVertical: t.space.md,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.borderSoft,
  },
  context: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    paddingHorizontal: t.sizes.gutter,
    paddingVertical: t.space.sm,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.borderSoft,
  },
  list: { paddingTop: t.space.md },
  empty: { padding: t.sizes.gutter, textAlign: 'center' },
  closed: {
    alignItems: 'center',
    gap: t.space.xxs,
    padding: t.space.lg,
    borderTopWidth: 1,
    borderTopColor: t.colors.borderSoft,
    backgroundColor: t.colors.surface,
  },
}));
