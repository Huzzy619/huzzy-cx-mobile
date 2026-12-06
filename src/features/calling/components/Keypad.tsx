import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Text } from '@/ui';

import { DTMF_KEYS, type DtmfKey } from '../machine';

const LETTERS: Partial<Record<DtmfKey, string>> = {
  '2': 'ABC',
  '3': 'DEF',
  '4': 'GHI',
  '5': 'JKL',
  '6': 'MNO',
  '7': 'PQRS',
  '8': 'TUV',
  '9': 'WXYZ',
  '0': '+',
};

/** MOB-CALL-25: tones go to the customer's phone line through LiveKit's SIP bridge. */
export function Keypad({ onKey }: { onKey: (key: DtmfKey) => void }) {
  const styles = useStyles();
  const [typed, setTyped] = useState('');
  return (
    <View style={styles.wrap} testID="call-keypad">
      <Text variant="title" mono style={styles.typed} numberOfLines={1}>
        {typed || ' '}
      </Text>
      <View style={styles.grid}>
        {DTMF_KEYS.map((key) => (
          <Pressable
            key={key}
            onPress={() => {
              haptic.selection();
              setTyped((t) => (t + key).slice(-24));
              onKey(key);
            }}
            style={({ pressed }) => [styles.key, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Key ${key}`}
            testID={`dtmf-${key}`}
          >
            <Text variant="title">{key}</Text>
            <Text variant="caption" color="textMuted">
              {LETTERS[key] ?? ' '}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { alignItems: 'center', gap: t.space.lg },
  typed: { minHeight: 32 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: t.space.lg, maxWidth: 280 },
  key: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.sunken,
  },
  pressed: { opacity: 0.6 },
}));
