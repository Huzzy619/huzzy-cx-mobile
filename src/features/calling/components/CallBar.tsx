import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { maskPII } from '@/core/pii';
import { makeStyles } from '@/theme';
import { Icon, Text } from '@/ui';

import { elapsedLabel, isLive } from '../machine';
import { useCall } from '../manager';

/** MOB-IA-04: while a call is live, a bar on every screen returns to it. */
export function CallBar() {
  const styles = useStyles();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const call = useCall();
  const [now, setNow] = useState(() => Date.now());
  const live = isLive(call);

  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live]);

  if (!live || !call.call) return null;
  // A supervisor's intervention returns to its own screen (M09).
  const screen = call.call.intervention ? '/intervention/' : '/call/';
  if (pathname.startsWith(screen)) return null;
  const status =
    call.phase === 'connecting'
      ? 'Connecting…'
      : call.phase === 'reconnecting'
        ? 'Reconnecting…'
        : call.onHold
          ? 'On hold'
          : elapsedLabel(call.connectedAt, now);

  return (
    <Pressable
      onPress={() =>
        router.push(
          call.call?.intervention ? `/intervention/${call.call.interactionId}` : `/call/${call.call?.interactionId}`,
        )
      }
      style={[styles.bar, { paddingTop: insets.top + 6 }]}
      accessibilityRole="button"
      accessibilityLabel={`Return to call, ${status}`}
      testID="call-bar"
    >
      <Icon name="voice" size={16} color="onBrand" />
      <Text variant="footnote" weight="semibold" color="onBrand" numberOfLines={1} style={styles.flex}>
        {call.call.intervention ? 'Supervising · ' : ''}
        {call.call.label ? maskPII(call.call.label) : 'Call'}
      </Text>
      <Text variant="footnote" mono color="onBrand">
        {status}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    paddingHorizontal: t.sizes.gutter,
    paddingBottom: 6,
    backgroundColor: t.colors.verified,
  },
  flex: { flex: 1 },
}));
