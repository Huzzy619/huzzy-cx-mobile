import type { TextStyle } from 'react-native';

/**
 * Mobile type scale (MOB-TOK §3). Each weight is its own font family: Android can't synthesise
 * weights from a custom font, so `fontWeight` is never relied on.
 */
export const fontFamilies = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  mono: 'GeistMono_400Regular',
  monoMedium: 'GeistMono_500Medium',
} as const;

export type Weight = 'regular' | 'medium' | 'semibold' | 'bold';

type Variant = { fontSize: number; lineHeight: number; weight: Weight; maxScale: number };

export const typeScale = {
  caption: { fontSize: 12, lineHeight: 16, weight: 'medium', maxScale: 2 },
  footnote: { fontSize: 13, lineHeight: 18, weight: 'regular', maxScale: 2 },
  body: { fontSize: 15, lineHeight: 22, weight: 'regular', maxScale: 2 },
  bodyLg: { fontSize: 17, lineHeight: 24, weight: 'regular', maxScale: 2 },
  title: { fontSize: 20, lineHeight: 26, weight: 'semibold', maxScale: 2 },
  headline: { fontSize: 24, lineHeight: 30, weight: 'bold', maxScale: 2 },
  metric: { fontSize: 32, lineHeight: 38, weight: 'semibold', maxScale: 1.5 },
  display: { fontSize: 40, lineHeight: 46, weight: 'bold', maxScale: 1.5 },
} as const satisfies Record<string, Variant>;

export type TypeVariant = keyof typeof typeScale;

export function textStyle(variant: TypeVariant, weight?: Weight, mono = false): TextStyle {
  const v = typeScale[variant];
  const w = weight ?? v.weight;
  const fontFamily = mono ? (w === 'regular' ? fontFamilies.mono : fontFamilies.monoMedium) : fontFamilies[w];
  return { fontSize: v.fontSize, lineHeight: v.lineHeight, fontFamily };
}
