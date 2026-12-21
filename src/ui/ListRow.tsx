import { useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Icon } from '@/ui/Icon';
import { useKoraMark, type Mark } from '@/ui/koraMarks';
import { Text } from '@/ui/Text';

export type ListRowProps = {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Shows a chevron when the row navigates. */
  chevron?: boolean;
  onPress?: () => void;
  /** Long-press opens the row's context menu (MOB-PRIN-19). */
  onLongPress?: () => void;
  separator?: boolean;
  testID?: string;
  accessibilityHint?: string;
  /** The record this row shows, so Ask Kora's area selection can name it (AK19). */
  mark?: Mark;
};

/** MOB-CMP-05. Rows replace tables on mobile: the two most important fields, then detail on tap. */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  chevron,
  onPress,
  onLongPress,
  separator = true,
  testID,
  accessibilityHint,
  mark,
}: ListRowProps) {
  const theme = useTheme();
  const ref = useRef<React.ComponentRef<typeof Pressable>>(null);
  useKoraMark(ref, mark ?? null);
  const styles = useStyles();
  return (
    <Pressable
      ref={ref}
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.row,
        { minHeight: subtitle ? theme.sizes.rowTwoLine : theme.sizes.row },
        pressed && { backgroundColor: theme.colors.sunken },
      ]}
    >
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={[styles.body, separator && styles.separator]}>
        <View style={styles.text}>
          <Text variant="body" weight="medium" numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="footnote" color="textMuted" numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {trailing}
        {chevron ? <Icon name="chevronRight" size={14} color="textMuted" /> : null}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: t.sizes.gutter, backgroundColor: t.colors.surface },
  leading: { marginRight: t.space.md },
  body: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: t.space.sm,
    paddingRight: t.sizes.gutter,
    paddingVertical: t.space.md,
  },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.borderSoft },
  text: { flex: 1, gap: t.space.xxs },
}));
