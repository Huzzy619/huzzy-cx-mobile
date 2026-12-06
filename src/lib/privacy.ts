import * as ScreenCapture from 'expo-screen-capture';
import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * MOB-SEC-42 for screens that show customer data (replay, customer profile): no screenshots or
 * screen recording, and the app switcher shows a blur (iOS) or a blank card (Android FLAG_SECURE).
 * Keyed so two private screens on the stack don't release each other.
 */
export function usePrivateScreen(key: string) {
  useEffect(() => {
    void ScreenCapture.preventScreenCaptureAsync(key).catch(() => undefined);
    if (Platform.OS === 'ios') void ScreenCapture.enableAppSwitcherProtectionAsync(0.8).catch(() => undefined);
    return () => {
      void ScreenCapture.allowScreenCaptureAsync(key).catch(() => undefined);
      if (Platform.OS === 'ios') void ScreenCapture.disableAppSwitcherProtectionAsync().catch(() => undefined);
    };
  }, [key]);
}
