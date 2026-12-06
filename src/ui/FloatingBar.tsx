import { BlurView } from 'expo-blur';
import { GlassContainer, GlassView } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useReduceTransparency } from '@/lib/a11y';
import { makeStyles, toneColors, useTheme, type Tone } from '@/theme';
import { glassAvailable, pickMaterial } from '@/ui/material';

export type FloatingBarProps = {
  children: ReactNode;
  /** Tinted glass for a primary action group (MOB-TOK-55); neutral by default. */
  tone?: Tone;
  style?: StyleProp<ViewStyle>;
  /** Spacing used when glass shapes morph together (iOS 26). */
  spacing?: number;
  testID?: string;
};

/**
 * MOB-CMP-17. The one component that chooses the floating material: glass on iOS 26+, system blur on older
 * iOS, a tonal surface on Android, solid under Reduce Transparency. Use it for action bars, the composer,
 * call controls and the call pill — never for content (MOB-TOK-50).
 */
export function FloatingBar({ children, tone = 'neutral', style, spacing = 8, testID }: FloatingBarProps) {
  const theme = useTheme();
  const styles = useStyles();
  const reduceTransparency = useReduceTransparency();
  const material = pickMaterial({ os: Platform.OS, glassAvailable: glassAvailable(), reduceTransparency });
  const tint =
    tone === 'neutral' ? undefined : tone === 'brand' ? theme.colors.brand : toneColors(theme.colors, tone).fg;

  if (material === 'glass') {
    return (
      <GlassContainer spacing={spacing} style={[styles.shape, style]} testID={testID}>
        <GlassView
          glassEffectStyle="regular"
          tintColor={tint}
          isInteractive
          style={[StyleSheet.absoluteFill, styles.radius]}
        />
        <View style={styles.content}>{children}</View>
      </GlassContainer>
    );
  }

  if (material === 'blur') {
    return (
      <View style={[styles.shape, styles.radius, styles.clip, styles.hairline, style]} testID={testID}>
        <BlurView tint="systemChromeMaterial" intensity={80} style={StyleSheet.absoluteFill} />
        <View style={styles.content}>{children}</View>
      </View>
    );
  }

  return (
    <View
      testID={testID}
      style={[styles.shape, styles.radius, material === 'tonal' ? styles.tonal : styles.solid, styles.hairline, style]}
    >
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  shape: { minHeight: 56 },
  radius: { borderRadius: 28 },
  clip: { overflow: 'hidden' },
  hairline: { borderWidth: StyleSheet.hairlineWidth, borderColor: t.colors.border },
  // Material 3 surface-container-high equivalent with tonal elevation.
  tonal: { backgroundColor: t.colors.overlay, elevation: 3 },
  solid: { backgroundColor: t.colors.overlay },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    paddingHorizontal: t.space.sm,
    paddingVertical: t.space.sm,
  },
}));
