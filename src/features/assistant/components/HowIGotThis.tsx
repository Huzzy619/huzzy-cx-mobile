import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { formatDate, formatDateTime } from '@/core/format';
import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { useProvenanceStore, type ProvenanceEntry } from '../provenance';

/** "14 Nov – 13 Dec": the window's end is exclusive, so show the day before. */
export function windowText(start?: string | null, end?: string | null): string | null {
  if (!start || !end) return null;
  const last = new Date(new Date(end).getTime() - 1);
  const first = formatDate(start, { day: 'numeric', month: 'short', year: undefined });
  const final = formatDate(last, { day: 'numeric', month: 'short', year: undefined });
  return first === final ? first : `${first} – ${final}`;
}

export function details(entry: ProvenanceEntry): string[] {
  const parts: string[] = [];
  const window = windowText(entry.start, entry.end);
  if (window) parts.push(window);
  for (const [name, value] of Object.entries(entry.filters)) parts.push(`${name}: ${value}`);
  if (entry.count != null) parts.push(`${entry.count.toLocaleString()} ${entry.count === 1 ? 'record' : 'records'}`);
  if (entry.excludes_simulations) parts.push('simulated conversations left out');
  if (entry.own_only) parts.push('only your own conversations');
  parts.push(`read ${formatDateTime(entry.read_at)}`);
  return parts;
}

/**
 * "How I got this" under an answer (ASK-UX-30): each lookup in plain words, with its date window, filters,
 * how many records came back, whether simulated conversations were left out and when it was read. A
 * figure's "How I got this" link opens it with that lookup marked (ASK-UI-05).
 */
export function HowIGotThis({ entries }: { entries: ProvenanceEntry[] }) {
  const styles = useStyles();
  const focus = useProvenanceStore((state) => state.focus);
  const setFocus = useProvenanceStore((state) => state.setFocus);
  const focused = entries.some((entry) => entry.id === focus);
  const [opened, setOpened] = useState(false);
  // A figure's link asked for one of these lookups: the list shows it.
  const open = opened || focused;

  if (!entries.length) return null;
  return (
    <View style={styles.root} testID="kora-how">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptic.selection();
          setOpened(!open);
          if (focused) setFocus(null);
        }}
        hitSlop={8}
        style={styles.toggle}
        testID="kora-how-toggle"
      >
        <Text variant="caption" color="textMuted">
          How I got this
        </Text>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={12} color="textMuted" />
      </Pressable>
      {open ? (
        <View style={styles.list}>
          {entries.map((entry) => (
            <View
              key={entry.id}
              style={[styles.entry, entry.id === focus && styles.focused]}
              accessibilityState={{ selected: entry.id === focus }}
              testID={entry.id === focus ? 'kora-how-entry-focused' : 'kora-how-entry'}
            >
              <Text variant="footnote" weight="medium">
                {entry.label}
              </Text>
              <Text variant="caption" color="textMuted">
                {details(entry).join(' · ')}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.xs },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  list: { gap: t.space.xs, borderLeftWidth: 1, borderLeftColor: t.colors.border, paddingLeft: t.space.sm },
  entry: { gap: 2, borderRadius: t.radius.control, padding: t.space.xs },
  focused: { backgroundColor: t.colors.sunken },
}));
