import { View } from 'react-native';

import { maskPII } from '@/core/pii';
import { makeStyles } from '@/theme';
import type { Colors } from '@/theme/colors';
import { Text } from '@/ui';

import { groupEntries, isShortValue, valueKind, type ValueKind } from '../tool-calls';

/** Plain values are coloured by type so numbers and yes/no stand out from text. */
const VALUE_COLOR: Record<Exclude<ValueKind, 'group'>, keyof Colors> = {
  empty: 'textMuted',
  boolean: 'info',
  number: 'ai',
  text: 'textPrimary',
};

function plainText(value: unknown): string {
  switch (valueKind(value)) {
    case 'empty':
      return 'empty';
    case 'boolean':
      return value ? 'yes' : 'no';
    case 'number':
      return (value as number).toLocaleString();
    default:
      return maskPII(String(value)); // tool results are redacted server-side; still masked for display
  }
}

/**
 * A tool result as nested fields: a short value sits beside its label, long text and nested
 * groups go underneath, and nested groups are indented with a rule down the side.
 */
export function ResultFields({ value, depth = 0 }: { value: unknown; depth?: number }) {
  const styles = useStyles();
  const kind = valueKind(value);

  if (kind !== 'group') {
    return (
      <Text variant="footnote" color={VALUE_COLOR[kind]} tabular={kind === 'number'}>
        {plainText(value)}
      </Text>
    );
  }

  const entries = groupEntries(value as object);
  if (entries.length === 0) {
    return (
      <Text variant="footnote" color="textMuted">
        none
      </Text>
    );
  }
  return (
    <View style={[styles.group, depth > 0 && styles.nested]}>
      {entries.map(([label, item], index) => (
        <View key={`${index}-${label}`} style={isShortValue(item) ? styles.inline : styles.field}>
          <Text variant="caption" color="textMuted" style={isShortValue(item) && styles.inlineLabel}>
            {label}
          </Text>
          <ResultFields value={item} depth={depth + 1} />
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.space.sm },
  nested: { borderLeftWidth: 2, borderLeftColor: t.colors.borderSoft, paddingLeft: t.space.sm },
  field: { gap: t.space.xxs },
  inline: { flexDirection: 'row', alignItems: 'baseline', gap: t.space.md },
  inlineLabel: { flex: 1 },
}));
