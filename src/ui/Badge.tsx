import { View } from 'react-native';

import { humanize } from '@/core/format';
import { makeStyles, toneColors, useTheme, type Tone } from '@/theme';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/icons';
import { Text } from '@/ui/Text';

export type BadgeProps = { label: string; tone?: Tone; icon?: IconName };

/** MOB-CMP-04. Never colour-only: always text, optionally an icon (TOK-13). */
export function Badge({ label, tone = 'neutral', icon }: BadgeProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { fg, bg } = toneColors(theme.colors, tone);
  return (
    <View style={[styles.badge, { backgroundColor: bg }]} accessibilityRole="text" accessibilityLabel={label}>
      {icon ? <Icon name={icon} size={12} rawColor={fg} /> : null}
      <Text variant="caption" weight="semibold" style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}

/** Status → tone. Same meaning as web StatusBadge; unknown statuses are neutral. */
const STATUS_TONE: Record<string, Tone> = {
  active: 'verified',
  completed: 'verified',
  resolved: 'verified',
  connected: 'verified',
  approved: 'verified',
  verified: 'verified',
  available: 'verified',
  in_progress: 'info',
  live: 'info',
  queued: 'info',
  pending: 'degraded',
  waiting: 'degraded',
  unverified: 'degraded',
  degraded: 'degraded',
  expiring: 'degraded',
  simulation: 'degraded',
  failed: 'critical',
  rejected: 'critical',
  error: 'critical',
  abandoned: 'critical',
  disconnected: 'critical',
  suspended: 'critical',
  offline: 'neutral',
  draft: 'neutral',
  disabled: 'neutral',
};

export function statusTone(status: string | null | undefined): Tone {
  return (status && STATUS_TONE[status]) || 'neutral';
}

export function StatusBadge({ status, label }: { status: string | null | undefined; label?: string }) {
  return <Badge label={label ?? humanize(status)} tone={statusTone(status)} />;
}

const useStyles = makeStyles((t) => ({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: t.space.xs,
    borderRadius: t.radius.full,
    paddingHorizontal: t.space.sm,
    paddingVertical: t.space.xxs,
  },
}));
