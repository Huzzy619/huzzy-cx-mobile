import { Pressable, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui/Text';

export type Segment<T extends string> = { value: T; label: string; count?: number };

/** MOB-CMP-09. Candidate to swap for the native SwiftUI/Compose segmented control later. */
export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
}: {
  segments: Segment<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {segments.map((segment) => {
        const selected = segment.value === value;
        return (
          <Pressable
            key={segment.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) {
                haptic.selection();
                onChange(segment.value);
              }
            }}
            style={[styles.segment, selected && { backgroundColor: theme.colors.surface }]}
          >
            <Text
              variant="footnote"
              weight={selected ? 'semibold' : 'medium'}
              color={selected ? 'textPrimary' : 'textMuted'}
            >
              {segment.count != null ? `${segment.label} ${segment.count}` : segment.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  track: { flexDirection: 'row', backgroundColor: t.colors.sunken, borderRadius: t.radius.control, padding: 3 },
  segment: {
    flex: 1,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: t.radius.control - 2,
  },
}));
