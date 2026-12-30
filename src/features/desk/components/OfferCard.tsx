import { memo, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { maskPII } from '@/core/pii';
import { makeStyles } from '@/theme';
import { Badge, Button, Countdown, ProvenanceLabel, Text } from '@/ui';

import type { Offer } from '../api';
import { secondsLeft } from '../model';

const VERIFICATION: Record<string, { label: string; tone: 'verified' | 'degraded' | 'neutral' }> = {
  cleared: { label: 'ID&V cleared', tone: 'verified' },
  by_number: { label: 'Known by number', tone: 'neutral' },
  failed: { label: 'ID&V failed', tone: 'degraded' },
  partial: { label: 'ID&V partial', tone: 'degraded' },
  unknown: { label: 'ID&V not done', tone: 'neutral' },
};

/**
 * MOB-CMP-20: who, why the AI handed over (AI-labelled), ID&V, and a countdown that matches the
 * server's expiry. Tap the body for the screen-pop; Accept / Decline are always visible.
 */
export const OfferCard = memo(function OfferCard({
  offer,
  totalSeconds,
  busy,
  onAccept,
  onDecline,
  onPreview,
}: {
  offer: Offer;
  totalSeconds: number;
  busy: boolean;
  onAccept: (offer: Offer) => void;
  onDecline: (offer: Offer) => void;
  onPreview: (offer: Offer) => void;
}) {
  const styles = useStyles();
  const expiresAt = Date.parse(offer.expires_at);
  const [expired, setExpired] = useState(() => secondsLeft(offer.expires_at, Date.now()) === 0);
  useEffect(() => {
    const left = secondsLeft(offer.expires_at, Date.now());
    if (!left) return setExpired(true);
    const timer = setTimeout(() => setExpired(true), left * 1000);
    return () => clearTimeout(timer);
  }, [offer.expires_at]);
  const verification = VERIFICATION[offer.verification_state] ?? VERIFICATION.unknown;
  const who = offer.customer_ref || offer.from_number;

  return (
    <View style={[styles.card, expired && styles.expired]} testID={`offer-${offer.id}`}>
      <Pressable
        onPress={() => onPreview(offer)}
        style={styles.top}
        accessibilityRole="button"
        accessibilityLabel={`Escalation from ${who ? maskPII(who) : 'a customer'}. Show details`}
      >
        <View style={styles.body}>
          <View style={styles.row}>
            <Text variant="body" weight="semibold" numberOfLines={1} style={styles.flex}>
              {who ? maskPII(who) : 'Customer'}
            </Text>
            {offer.channel === 'voice' ? <Badge label="Call" tone="verified" /> : null}
            {offer.is_simulation ? <Badge label="Test" tone="info" /> : null}
          </View>
          {offer.handoff_reason ? (
            <Text variant="footnote" color="textSecondary" numberOfLines={2}>
              {`Handed over: ${offer.handoff_reason}`}
            </Text>
          ) : null}
          {offer.summary_line ? (
            <View style={styles.ai}>
              <ProvenanceLabel kind="ai" />
              <Text variant="footnote" color="textSecondary" numberOfLines={2} style={styles.flex}>
                {maskPII(offer.summary_line)}
              </Text>
            </View>
          ) : null}
          <Badge label={verification.label} tone={verification.tone} />
        </View>
        {expired ? (
          <Text variant="caption" color="degraded">
            Expired
          </Text>
        ) : (
          <Countdown expiresAt={expiresAt} total={totalSeconds} />
        )}
      </Pressable>
      <View style={styles.actions}>
        <Button
          title="Decline"
          variant="secondary"
          onPress={() => onDecline(offer)}
          disabled={busy || expired}
          testID={`offer-decline-${offer.id}`}
        />
        <View style={styles.flex}>
          <Button
            title={offer.channel === 'voice' ? 'Answer' : 'Accept'}
            variant="verified"
            onPress={() => onAccept(offer)}
            loading={busy}
            disabled={expired}
            testID={`offer-accept-${offer.id}`}
          />
        </View>
      </View>
    </View>
  );
});

const useStyles = makeStyles((t) => ({
  card: {
    gap: t.space.md,
    padding: t.space.lg,
    borderRadius: t.radius.card,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.verified,
  },
  expired: { opacity: 0.55, borderColor: t.colors.border },
  top: { flexDirection: 'row', gap: t.space.md, alignItems: 'flex-start' },
  body: { flex: 1, gap: t.space.xs, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, alignSelf: 'stretch' },
  ai: { flexDirection: 'row', gap: t.space.xs, alignItems: 'flex-start', alignSelf: 'stretch' },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: t.space.sm },
}));
