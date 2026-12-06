import { forwardRef, useState } from 'react';
import { TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { t as translate } from '@/i18n';
import { makeStyles, textStyle, useTheme } from '@/theme';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

export type InputProps = TextInputProps & {
  label: string;
  error?: string | null;
  hint?: string;
};

/** MOB-CMP-06. Labels always visible; errors below the field; never placeholder-as-label. */
export const Input = forwardRef<TextInputInstance, InputProps>(function Input(
  { label, error, hint, style, ...rest },
  ref,
) {
  const theme = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text variant="footnote" weight="medium" color="textSecondary">
        {label}
      </Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={theme.colors.textMuted}
        selectionColor={theme.colors.brand}
        style={[
          styles.input,
          focused && { borderColor: theme.colors.brand },
          error ? { borderColor: theme.colors.critical } : null,
          style,
        ]}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        {...rest}
      />
      {error ? (
        <Text variant="footnote" color="critical" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="footnote" color="textMuted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
});

export const PasswordInput = forwardRef<TextInputInstance, InputProps>(function PasswordInput(props, ref) {
  const [visible, setVisible] = useState(false);
  const styles = useStyles();
  return (
    <View>
      <Input
        ref={ref}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="password"
        autoComplete="current-password"
        {...props}
        style={styles.passwordInput}
      />
      <View style={styles.reveal}>
        <IconButton
          icon={visible ? 'eyeOff' : 'eye'}
          color="textMuted"
          size={20}
          accessibilityLabel={visible ? translate('common.hide') : translate('common.reveal')}
          onPress={() => setVisible((v) => !v)}
        />
      </View>
    </View>
  );
});

export function SearchField(props: TextInputProps) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.search}>
      <Icon name="search" size={16} color="textMuted" />
      <TextInput
        accessibilityRole="search"
        placeholderTextColor={theme.colors.textMuted}
        selectionColor={theme.colors.brand}
        clearButtonMode="while-editing"
        returnKeyType="search"
        autoCorrect={false}
        style={styles.searchInput}
        {...props}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  field: { gap: t.space.xs },
  input: {
    ...textStyle('body'),
    color: t.colors.textPrimary,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radius.control,
    paddingHorizontal: t.space.md,
    minHeight: t.sizes.button,
  },
  passwordInput: { paddingRight: 48 },
  reveal: { position: 'absolute', right: t.space.sm, top: 28 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    backgroundColor: t.colors.sunken,
    borderRadius: t.radius.control,
    paddingHorizontal: t.space.md,
    minHeight: 40,
  },
  searchInput: { ...textStyle('body'), flex: 1, color: t.colors.textPrimary, paddingVertical: t.space.sm },
}));
