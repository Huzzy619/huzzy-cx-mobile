import { SymbolView } from 'expo-symbols';
import { I18nManager, type ColorValue } from 'react-native';

import { useTheme } from '@/theme';
import type { Colors } from '@/theme/colors';
import { icons, type IconName } from '@/ui/icons';

export type IconProps = {
  name: IconName;
  size?: number;
  color?: keyof Colors;
  /** For tinted surfaces where the colour isn't a theme role (e.g. text on a critical fill). */
  rawColor?: ColorValue;
  accessibilityLabel?: string;
};

/** Icons that point along the reading direction, so they mirror in right-to-left layouts (M13). */
const MIRRORED = new Set<IconName>(['chevronRight']);

/** SF Symbol on iOS, Material Symbol on Android (MOB-TOK-40). Decorative unless given a label. */
export function Icon({ name, size = 20, color = 'textPrimary', rawColor, accessibilityLabel }: IconProps) {
  const theme = useTheme();
  return (
    <SymbolView
      name={icons[name]}
      size={size}
      tintColor={rawColor ?? theme.colors[color]}
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      style={[
        { width: size, height: size },
        I18nManager.isRTL && MIRRORED.has(name) && { transform: [{ scaleX: -1 }] },
      ]}
    />
  );
}
