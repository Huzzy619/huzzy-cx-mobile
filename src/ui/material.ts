import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform } from 'react-native';

export type Material = 'glass' | 'blur' | 'tonal' | 'solid';

/**
 * Which material a floating control uses (MOB-TOK-51): decided once here, never per screen.
 * - iOS 26+ with Liquid Glass → glass
 * - older iOS → system blur
 * - Android → Material 3 tonal surface (no real-time blur on low-end devices)
 * - Reduce Transparency (iOS) → solid
 */
export function pickMaterial(options: { os: string; glassAvailable: boolean; reduceTransparency: boolean }): Material {
  if (options.reduceTransparency) return 'solid';
  if (options.os === 'ios') return options.glassAvailable ? 'glass' : 'blur';
  return 'tonal';
}

let glass: boolean | null = null;

export function glassAvailable(): boolean {
  if (glass === null) {
    try {
      glass = Platform.OS === 'ios' && isLiquidGlassAvailable();
    } catch {
      glass = false;
    }
  }
  return glass;
}
