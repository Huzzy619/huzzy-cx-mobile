import { Children, type ReactNode } from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { pseudoLocalize, usePseudoLocale } from '@/lib/pseudo-locale';

import { textStyle, useTheme, type TypeVariant, type Weight } from '@/theme';
import { typeScale } from '@/theme/typography';
import type { Colors } from '@/theme/colors';

export type TextProps = RNTextProps & {
  variant?: TypeVariant;
  weight?: Weight;
  /** A colour role from the theme — never a raw value (MOB-TOK-02). */
  color?: keyof Colors;
  mono?: boolean;
  /** Money, timers, counts, phone numbers (TOK-21). */
  tabular?: boolean;
  align?: 'left' | 'center' | 'right';
};

/** The only way to draw text (MOB-CMP-01). Scales with Dynamic Type up to the variant's cap (MOB-TOK-20). */
export function Text({
  variant = 'body',
  weight,
  color = 'textPrimary',
  mono,
  tabular,
  align,
  style,
  children,
  ...rest
}: TextProps) {
  const theme = useTheme();
  const pseudo = usePseudoLocale((s) => s.on);
  return (
    <RNText
      maxFontSizeMultiplier={typeScale[variant].maxScale}
      style={[
        textStyle(variant, weight, mono),
        { color: theme.colors[color] },
        tabular && { fontVariant: ['tabular-nums'] },
        align && { textAlign: align },
        style,
      ]}
      {...rest}
    >
      {pseudo ? pseudoChildren(children) : children}
    </RNText>
  );
}

/** Development only: the pseudo-locale check (M13). Strings change; anything else is left alone. */
function pseudoChildren(children: ReactNode): ReactNode {
  return Children.map(children, (child) => (typeof child === 'string' ? pseudoLocalize(child) : child));
}
