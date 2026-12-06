import { useMemo } from 'react';
import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { colorsFor, type Colors, type Scheme } from '@/theme/colors';
import { motion, radius, sizes, space } from '@/theme/spacing';
import { textStyle } from '@/theme/typography';

export type Theme = {
  scheme: Scheme;
  colors: Colors;
  space: typeof space;
  radius: typeof radius;
  sizes: typeof sizes;
  motion: typeof motion;
  text: typeof textStyle;
};

const cache = new Map<Scheme, Theme>();

export function themeFor(scheme: Scheme): Theme {
  let theme = cache.get(scheme);
  if (!theme) {
    theme = { scheme, colors: colorsFor(scheme), space, radius, sizes, motion, text: textStyle };
    cache.set(scheme, theme);
  }
  return theme;
}

/** The active theme. The user's choice is applied through Appearance (stores/preferences.ts). */
export function useTheme(): Theme {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return themeFor(scheme);
}

/**
 * Typed, per-scheme cached styles: `const useStyles = makeStyles((t) => ({ row: { padding: t.space.lg } }))`.
 * Styles are built once per scheme, not per render.
 */
type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

export function makeStyles<T extends NamedStyles<T>>(factory: (theme: Theme) => T | NamedStyles<T>) {
  const byScheme = new Map<Scheme, T>();
  return function useStyles(): T {
    const theme = useTheme();
    return useMemo(() => {
      let styles = byScheme.get(theme.scheme);
      if (!styles) {
        styles = StyleSheet.create(factory(theme) as T);
        byScheme.set(theme.scheme, styles);
      }
      return styles;
    }, [theme]);
  };
}

export { toneColors, type Tone } from '@/theme/colors';
export { textStyle, type TypeVariant, type Weight } from '@/theme/typography';
