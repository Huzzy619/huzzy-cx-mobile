import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { ApiError } from '@/api';
import { acceptVoiceOffer } from '@/features/calling';
import { ConversationRow, rowsOf, useConversations } from '@/features/conversations';
import { myDay } from '@/features/me';
import { announce } from '@/lib/a11y';
import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { EmptyState, PresenceDot, Screen, Section, Text, toast, TwoPane, useSizeClass } from '@/ui';
import type { Presence as Dot } from '@/ui';

import { useDeskHeartbeat, useOfferDecision, useOffers, usePresence, useSetPresence, type Offer } from '../api';
import { playOfferChime } from '../chime';
import { OfferCard } from '../components/OfferCard';
import { OfferPreviewSheet } from '../components/OfferPreviewSheet';
import { PresenceSheet } from '../components/PresenceSheet';
import { ThreadScreen } from './ThreadScreen';
import { goTarget, offerAnnouncement, PRESENCE_LABEL, ringingLine } from '../model';

const OFFER_SECONDS = 45;
const ACTIVE = { view: 'mine' as const, q: '', channel: null, status: 'in_progress' };
const MINE = { view: 'mine' as const, q: '', channel: null, status: null };
const DOT: Record<string, Dot> = { available: 'available', away: 'away', busy: 'busy' };

/**
 * MOB-SCR-10 Desk: presence, waiting offers (chime + haptic on arrival), active conversations and
 * today. `?accept=<assignment>` comes from the push's Accept action and accepts once on arrival.
 * On a tablet the open conversation sits beside the list instead of on its own screen (M13).
 */
export function DeskScreen() {
  const styles = useStyles();
  const router = useRouter();
  const params = useLocalSearchParams<{ accept?: string; go?: string }>();
  const presence = usePresence();
  const setPresence = useSetPresence();
  const offers = useOffers();
  const decide = useOfferDecision();
  const active = useConversations(ACTIVE);
  const mine = useConversations(MINE);
  const [sheet, setSheet] = useState(false);
  const [preview, setPreview] = useState<Offer | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const wide = useSizeClass() === 'regular';
  const [opened, setOpened] = useState<string | null>(null);
  const status = presence.data?.status ?? 'offline';
  useDeskHeartbeat(presence.data?.status);

  const activeRows = useMemo(() => rowsOf(active.data?.pages), [active.data]);
  const today = useMemo(() => myDay(rowsOf(mine.data?.pages)), [mine.data]);

  // Chime, haptic and a screen-reader announcement once per new offer while the Desk is open.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const list = offers.data ?? [];
    if (seen.current) {
      const fresh = list.filter((o) => !seen.current?.has(o.id));
      const message = offerAnnouncement(fresh);
      if (message) {
        haptic.arrival();
        playOfferChime();
        announce(message);
      }
    }
    seen.current = new Set(list.map((o) => o.id));
  }, [offers.data]);

  const openThread = useCallback(
    (interactionId: string) => {
      if (wide) setOpened(interactionId);
      else router.push(`/conversations/${interactionId}/thread`);
    },
    [wide, router],
  );

  const accept = useCallback(
    (offer: Pick<Offer, 'id'>) => {
      // Voice offers become calls on the phone (M07): the call manager accepts and joins the room.
      const full = offers.data?.find((o) => o.id === offer.id);
      if (full?.channel === 'voice') {
        haptic.confirm();
        void acceptVoiceOffer({
          id: full.id,
          interaction_id: full.interaction_id,
          label: full.customer_ref || full.from_number || 'Customer',
        });
        return;
      }
      setBusy(offer.id);
      decide.mutate(
        { assignmentId: offer.id, decision: 'accept' },
        {
          onSuccess: (result) => {
            const id = 'accepted' in result ? result.accepted?.interaction_id : undefined;
            if (id) openThread(id);
          },
          onError: (error) =>
            toast({
              kind: 'error',
              message:
                error instanceof ApiError && error.status < 500
                  ? 'This escalation is no longer available. It expired or was taken.'
                  : 'Not accepted. Check your connection and try again.',
            }),
          onSettled: () => setBusy(null),
        },
      );
    },
    [decide, openThread, offers.data],
  );

  const decline = useCallback(
    (offer: Offer) => {
      haptic.dismiss();
      decide.mutate({ assignmentId: offer.id, decision: 'decline' });
    },
    [decide],
  );

  // Accept from the notification: once per assignment, after the Desk has loaded.
  const handled = useRef<string | null>(null);
  useEffect(() => {
    const id = params.accept;
    // Wait for the offers too: a voice offer (M08 notification fallback) must be answered as a call.
    if (!id || handled.current === id || presence.isPending || offers.isPending) return;
    handled.current = id;
    router.setParams({ accept: undefined });
    accept({ id });
  }, [params.accept, presence.isPending, offers.isPending, accept, router]);

  // "Go available" / "Go away" from the my-day widget or a quick action (M12).
  useEffect(() => {
    const go = goTarget(params.go);
    if (!go || presence.isPending) return;
    router.setParams({ go: undefined });
    if (presence.data?.status === go) return;
    setPresence.mutate(go, {
      onSuccess: () => toast({ kind: 'success', message: `You're ${PRESENCE_LABEL[go].toLowerCase()}.` }),
      onError: () => toast({ kind: 'error', message: "Couldn't change your status. Try again." }),
    });
  }, [params.go, presence.isPending, presence.data?.status, setPresence, router]);

  if (presence.error instanceof ApiError && presence.error.status === 403) {
    return (
      <EmptyState
        icon="desk"
        title="You're not on the desk"
        body="Desk access needs an agent profile. Team members with the Agent role get one automatically."
      />
    );
  }

  const ringing = status === 'offline' ? null : ringingLine(presence.data?.surfaces);

  const desk = (
    <Screen query={{ ...offers, data: offers.data }}>
      {(waiting) => (
        <View style={styles.content}>
          {ringing ? (
            <Text variant="footnote" color="textMuted" testID="desk-ringing">
              {ringing}
            </Text>
          ) : null}
          {status === 'offline' ? (
            <Pressable onPress={() => setSheet(true)} style={styles.banner} accessibilityRole="button">
              <Text variant="body" weight="medium">
                {"You're offline"}
              </Text>
              <Text variant="footnote" color="textMuted">
                Set yourself Available to get escalations here.
              </Text>
            </Pressable>
          ) : null}

          <Section title={waiting.length ? `Waiting (${waiting.length})` : 'Waiting'}>
            <View style={styles.offers}>
              {waiting.length ? (
                waiting.map((offer) => (
                  <OfferCard
                    key={offer.id}
                    offer={offer}
                    totalSeconds={OFFER_SECONDS}
                    busy={busy === offer.id}
                    onAccept={accept}
                    onDecline={decline}
                    onPreview={setPreview}
                  />
                ))
              ) : (
                <Text variant="body" color="textMuted" style={styles.quiet}>
                  {status === 'available'
                    ? 'No escalations waiting. They ring here when they arrive.'
                    : 'Nothing waiting.'}
                </Text>
              )}
            </View>
          </Section>

          <Section title="Active">
            <View style={styles.group}>
              {activeRows.length ? (
                activeRows.map((row) => <ConversationRow key={row.id} row={row} onPress={openThread} />)
              ) : (
                <Text variant="body" color="textMuted" style={styles.quiet}>
                  No active conversations.
                </Text>
              )}
            </View>
          </Section>

          <Text variant="footnote" color="textMuted" testID="desk-today">
            {`Today: ${today.handled} handled`}
          </Text>
        </View>
      )}
    </Screen>
  );

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={() => setSheet(true)}
              style={styles.pill}
              accessibilityRole="button"
              accessibilityLabel={`Your status: ${PRESENCE_LABEL[status] ?? 'Offline'}. Change`}
              testID="presence-pill"
            >
              <PresenceDot presence={DOT[status] ?? 'offline'} />
              <Text variant="footnote" weight="medium">
                {PRESENCE_LABEL[status] ?? 'Offline'}
              </Text>
            </Pressable>
          ),
        }}
      />
      {wide ? (
        <TwoPane
          testID="desk-two-pane"
          list={desk}
          detail={
            opened ? (
              <ThreadScreen key={opened} interactionId={opened} pane={{ onClose: () => setOpened(null) }} />
            ) : (
              <EmptyState
                icon="desk"
                title="No conversation open"
                body="Accept an escalation or pick an active conversation to see it here."
              />
            )
          }
        />
      ) : (
        desk
      )}
      <PresenceSheet
        visible={sheet}
        presence={presence.data}
        onClose={() => setSheet(false)}
        onChoose={(next) =>
          setPresence.mutate(next, {
            onError: (error) =>
              toast({
                kind: 'error',
                message: `Status not changed. ${error instanceof ApiError ? error.message : 'Check your connection.'}`,
              }),
          })
        }
      />
      <OfferPreviewSheet offer={preview} onClose={() => setPreview(null)} onAccept={accept} />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.xl },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xs,
    paddingHorizontal: t.space.md,
    minHeight: 36,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.sunken,
  },
  banner: { gap: t.space.xxs, padding: t.space.lg, borderRadius: t.radius.card, backgroundColor: t.colors.degradedBg },
  offers: { gap: t.space.md },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
  quiet: { padding: t.space.lg },
}));
