import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { Text, type TextProps } from '@/ui/Text';

export type MaskedValueProps = {
  masked: string;
  /** Fetches the unmasked value (permission-checked and audited server-side). Omit when reveal isn't allowed. */
  onReveal?: () => Promise<string>;
  variant?: TextProps['variant'];
  mono?: boolean;
};

/**
 * MOB-CMP-14. Shows the masked form; revealing calls the API. The revealed value lives only in component
 * state — never persisted (MOB-SEC-40) — and is dropped when the component unmounts.
 */
export function MaskedValue({ masked, onReveal, variant = 'body', mono = true }: MaskedValueProps) {
  const theme = useTheme();
  const [revealed, setRevealed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function toggle() {
    if (revealed) {
      setRevealed(null);
      return;
    }
    if (!onReveal) return;
    setBusy(true);
    setFailed(false);
    try {
      setRevealed(await onReveal());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space.sm }}>
      <Text variant={variant} mono={mono} tabular selectable={Boolean(revealed)}>
        {revealed ?? masked}
      </Text>
      {onReveal ? (
        busy ? (
          <ActivityIndicator size="small" color={theme.colors.textMuted} />
        ) : (
          <Pressable accessibilityRole="button" hitSlop={12} onPress={toggle}>
            <Text variant="footnote" weight="semibold" color={failed ? 'critical' : 'brandText'}>
              {failed ? t('common.retry') : revealed ? t('common.hide') : t('common.reveal')}
            </Text>
          </Pressable>
        )
      ) : null}
    </View>
  );
}
