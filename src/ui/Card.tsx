import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { makeStyles } from '@/theme';
import { Text } from '@/ui/Text';

/** MOB-CMP-05. Content is solid with a hairline border — never glass (MOB-TOK-50). */
export function Card({ style, ...rest }: ViewProps) {
  const styles = useStyles();
  return <View style={[styles.card, style]} {...rest} />;
}

export function Section({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      {title || action ? (
        <View style={styles.sectionHeader}>
          {title ? (
            <Text variant="footnote" weight="semibold" color="textMuted" accessibilityRole="header">
              {title.toUpperCase()}
            </Text>
          ) : (
            <View />
          )}
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.colors.border,
    padding: t.space.lg,
  },
  section: { gap: t.space.sm },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: t.space.xs,
  },
}));
