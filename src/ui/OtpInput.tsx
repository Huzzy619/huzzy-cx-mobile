import { useRef } from 'react';
import { Pressable, TextInput, View, type TextInputInstance } from 'react-native';

import { makeStyles, textStyle, useTheme } from '@/theme';
import { Text } from '@/ui/Text';

export type OtpInputProps = {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  /** Called once all digits are entered. */
  onComplete?: (value: string) => void;
  error?: boolean;
  autoFocus?: boolean;
};

/**
 * MOB-CMP-06 one-time code: one hidden input (so OS one-time-code autofill and paste work) drawn as boxes.
 */
export function OtpInput({ value, onChange, length = 6, onComplete, error, autoFocus = true }: OtpInputProps) {
  const theme = useTheme();
  const styles = useStyles();
  const input = useRef<TextInputInstance>(null);
  const digits = value.split('');

  return (
    <Pressable onPress={() => input.current?.focus()} accessibilityLabel="One-time code">
      <View style={styles.row}>
        {Array.from({ length }, (_, i) => {
          const active = i === value.length;
          return (
            <View
              key={i}
              style={[
                styles.box,
                active && { borderColor: theme.colors.brand },
                error && { borderColor: theme.colors.critical },
              ]}
            >
              <Text variant="title" mono tabular>
                {digits[i] ?? ''}
              </Text>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={input}
        value={value}
        autoFocus={autoFocus}
        onChangeText={(text) => {
          const clean = text.replace(/\D/g, '').slice(0, length);
          onChange(clean);
          if (clean.length === length) onComplete?.(clean);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        style={styles.hidden}
        testID="otp-input"
      />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: t.space.sm, justifyContent: 'center' },
  box: {
    width: 46,
    height: 56,
    borderRadius: t.radius.control,
    borderWidth: 1.5,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hidden: { ...textStyle('body'), position: 'absolute', opacity: 0.01, height: 1, width: 1 },
}));
