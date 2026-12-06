import { View } from 'react-native';

import { initialsFor } from '@/core/roles';
import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui/Text';

const TINTS = ['aiBg', 'infoBg', 'verifiedBg', 'degradedBg', 'sunken'] as const;

function hash(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** MOB-CMP-10. Initials on a tint derived from the name; customers never get photos (MOB-TOK-42). */
export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const theme = useTheme();
  const tint = TINTS[hash(name) % TINTS.length];
  return (
    <View
      accessible={false}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: theme.colors[tint],
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text variant={size >= 44 ? 'title' : 'footnote'} weight="semibold" color="textSecondary">
        {initialsFor(name)}
      </Text>
    </View>
  );
}

export type Presence = 'available' | 'away' | 'oversight' | 'offline' | 'busy';

const PRESENCE_COLOR = {
  available: 'verified',
  busy: 'critical',
  away: 'degraded',
  oversight: 'info',
  offline: 'textMuted',
} as const;

export function PresenceDot({ presence, size = 10 }: { presence: Presence; size?: number }) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <View
      style={[
        styles.dot,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.colors[PRESENCE_COLOR[presence]] },
      ]}
    />
  );
}

const useStyles = makeStyles((t) => ({
  dot: { borderWidth: 2, borderColor: t.colors.surface },
}));
