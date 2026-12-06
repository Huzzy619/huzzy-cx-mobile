import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { makeStyles } from '@/theme';

/** Tablets and large phones in landscape: 768pt and wider get two panes (M13). */
export const REGULAR_MIN_WIDTH = 768;

export type SizeClass = 'compact' | 'regular';

export function sizeClassFor(width: number): SizeClass {
  return width >= REGULAR_MIN_WIDTH ? 'regular' : 'compact';
}

/** Follows rotation, split view and Stage Manager resizes. */
export function useSizeClass(): SizeClass {
  return sizeClassFor(useWindowDimensions().width);
}

/**
 * List on the left, detail on the right (M13: desk and floor on tablets). Callers decide what
 * opens where: on a phone they push a screen instead and never render this.
 */
export function TwoPane({ list, detail, testID }: { list: ReactNode; detail: ReactNode; testID?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.row} testID={testID}>
      <View style={styles.list}>{list}</View>
      <View style={styles.detail}>{detail}</View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flex: 1, flexDirection: 'row', backgroundColor: t.colors.canvas },
  list: { width: '40%', maxWidth: 440, minWidth: 320, borderRightWidth: 1, borderRightColor: t.colors.borderSoft },
  detail: { flex: 1 },
}));
