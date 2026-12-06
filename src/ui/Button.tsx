import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles, useTheme } from '@/theme';
import type { Colors } from '@/theme/colors';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/icons';
import { Text } from '@/ui/Text';

export type ButtonVariant = 'primary' | 'brand' | 'secondary' | 'ghost' | 'critical' | 'verified';
export type ButtonSize = 'md' | 'lg';

type Palette = { bg: keyof Colors | null; fg: keyof Colors; border?: keyof Colors };

const PALETTE: Record<ButtonVariant, Palette> = {
  primary: { bg: 'primary', fg: 'onPrimary' },
  // Coral fills always carry ink text (TOK-02).
  brand: { bg: 'brand', fg: 'onBrand' },
  secondary: { bg: 'surface', fg: 'textPrimary', border: 'border' },
  ghost: { bg: null, fg: 'brandText' },
  critical: { bg: 'critical', fg: 'onCritical' },
  verified: { bg: 'verified', fg: 'onVerified' },
};

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  loading?: boolean;
  /** Fires the confirm haptic on press (accept, approve). */
  confirm?: boolean;
  fullWidth?: boolean;
};

/** MOB-CMP-02. Loading keeps the width so the layout doesn't jump. */
export function Button({
  title,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  confirm = false,
  fullWidth = false,
  disabled,
  onPress,
  ...rest
}: ButtonProps) {
  const theme = useTheme();
  const styles = useStyles();
  const palette = PALETTE[variant];
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(inactive), busy: loading }}
      disabled={inactive}
      onPress={(event) => {
        if (confirm) haptic.confirm();
        onPress?.(event);
      }}
      style={({ pressed }) => [
        styles.base,
        { minHeight: size === 'lg' ? theme.sizes.buttonLg : theme.sizes.button },
        palette.bg && { backgroundColor: theme.colors[palette.bg] },
        palette.border && { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: theme.colors[palette.border] },
        fullWidth && styles.fullWidth,
        pressed && styles.pressed,
        inactive && !loading && styles.disabled,
      ]}
      {...rest}
    >
      <View style={[styles.content, loading && styles.hidden]}>
        {icon ? <Icon name={icon} size={18} color={palette.fg} /> : null}
        <Text variant={size === 'lg' ? 'bodyLg' : 'body'} weight="semibold" color={palette.fg}>
          {title}
        </Text>
      </View>
      {loading ? <ActivityIndicator style={StyleSheet.absoluteFill} color={theme.colors[palette.fg]} /> : null}
    </Pressable>
  );
}

export type IconButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  icon: IconName;
  accessibilityLabel: string;
  color?: keyof Colors;
  size?: number;
};

/** MOB-CMP-03. Always at least the minimum touch target via hit slop. */
export function IconButton({ icon, color = 'textPrimary', size = 22, ...rest }: IconButtonProps) {
  const theme = useTheme();
  const slop = Math.max(0, (theme.sizes.touch - size) / 2);
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={slop}
      style={({ pressed }) => [{ padding: 4 }, pressed && { opacity: 0.5 }]}
      {...rest}
    >
      <Icon name={icon} size={size} color={color} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  base: {
    borderRadius: t.radius.control,
    paddingHorizontal: t.space.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  fullWidth: { alignSelf: 'stretch' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.45 },
  hidden: { opacity: 0 },
}));
