import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { haptic } from '@/lib/haptics';
import { useTheme } from '@/theme';
import { FloatingBar } from '@/ui/FloatingBar';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/icons';
import { Text } from '@/ui/Text';

export type ToastKind = 'success' | 'error' | 'info';
export type ToastInput = {
  kind?: ToastKind;
  message: string;
  action?: { label: string; onPress: () => void };
  durationMs?: number;
};
type ToastItem = ToastInput & { id: number };

let nextId = 1;

export const useToasts = create<{ current: ToastItem | null; show: (t: ToastInput) => void; dismiss: () => void }>(
  (set) => ({
    current: null,
    show: (input) => set({ current: { ...input, id: nextId++ } }),
    dismiss: () => set({ current: null }),
  }),
);

/** MOB-CMP-11: one toast at a time, above the tab bar; optional single action (Undo, Retry). */
export function toast(input: ToastInput) {
  if (input.kind === 'error') haptic.error();
  useToasts.getState().show(input);
}

const ICON: Record<ToastKind, { name: IconName; color: 'verified' | 'critical' | 'info' }> = {
  success: { name: 'check', color: 'verified' },
  error: { name: 'error', color: 'critical' },
  info: { name: 'info', color: 'info' },
};

export function ToastHost({ bottomOffset = 72 }: { bottomOffset?: number }) {
  const { current, dismiss } = useToasts();
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(dismiss, current.durationMs ?? (current.action ? 6000 : 3500));
    return () => clearTimeout(timer);
  }, [current, dismiss]);

  if (!current) return null;
  const icon = ICON[current.kind ?? 'info'];
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end' }]}>
      <Animated.View
        key={current.id}
        entering={FadeInDown.duration(theme.motion.sheet)}
        exiting={FadeOutDown.duration(theme.motion.press)}
        style={{ marginHorizontal: theme.sizes.gutter, marginBottom: insets.bottom + bottomOffset }}
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
      >
        <FloatingBar testID="toast">
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.space.sm,
              paddingHorizontal: theme.space.sm,
            }}
          >
            <Icon name={icon.name} size={18} color={icon.color} />
            <Text variant="body" style={{ flex: 1 }} numberOfLines={2}>
              {current.message}
            </Text>
          </View>
          {current.action ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={12}
              onPress={() => {
                current.action?.onPress();
                dismiss();
              }}
              style={{ paddingHorizontal: theme.space.md }}
            >
              <Text variant="body" weight="semibold" color="brandText">
                {current.action.label}
              </Text>
            </Pressable>
          ) : null}
        </FloatingBar>
      </Animated.View>
    </View>
  );
}
