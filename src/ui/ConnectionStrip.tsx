import { View } from 'react-native';

import { t } from '@/i18n';
import { useDataSaver } from '@/lib/data-saver';
import { useRealtimeState, type ConnectionState } from '@/lib/realtime';
import { makeStyles } from '@/theme';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

/** What the strip says for a connection state; null = nothing to show (MOB-PRIN-16, RT-10). */
export function stripFor(
  state: ConnectionState,
  since: number,
  format: (ms: number) => string = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
): { tone: 'degraded' | 'critical'; message: string } | null {
  switch (state) {
    case 'reconnecting':
      return { tone: 'degraded', message: t('connection.reconnecting') };
    case 'offline':
      return { tone: 'degraded', message: t('connection.offline', { time: format(since) }) };
    case 'failed':
      return { tone: 'critical', message: t('connection.failed', { time: format(since) }) };
    default:
      return null;
  }
}

/**
 * Persistent, non-blocking strip under the header (MOB-IA-05, MOB-CMP-28): never covers content,
 * never replaces it. Announced to screen readers when it appears. When the connection is fine and
 * data saver is on, a quiet "Data saver on" line takes its place (MOB-SCOPE-10).
 */
export function ConnectionStrip() {
  const styles = useStyles();
  const { state, since } = useRealtimeState();
  const dataSaver = useDataSaver();
  const strip = stripFor(state, since);
  if (!strip) {
    if (!dataSaver) return null;
    return (
      <View style={styles.quiet} testID="data-saver-on">
        <Icon name="info" size={12} color="textMuted" />
        <Text variant="caption" color="textMuted">
          {t('connection.dataSaver')}
        </Text>
      </View>
    );
  }
  return (
    <View
      style={[styles.strip, strip.tone === 'critical' ? styles.critical : styles.degraded]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID={`connection-${state}`}
    >
      <Icon name="info" size={14} color={strip.tone} />
      <Text variant="caption" color={strip.tone} style={styles.text}>
        {strip.message}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    paddingHorizontal: t.sizes.gutter,
    paddingVertical: t.space.sm,
  },
  quiet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xs,
    paddingHorizontal: t.sizes.gutter,
    paddingVertical: t.space.xs,
  },
  degraded: { backgroundColor: t.colors.degradedBg },
  critical: { backgroundColor: t.colors.criticalBg },
  text: { flex: 1 },
}));
