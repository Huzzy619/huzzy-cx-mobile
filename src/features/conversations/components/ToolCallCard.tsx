import { memo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { humanize } from '@/core/format';
import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Badge, Icon, Text } from '@/ui';

import { offsetLabel, type ToolCall } from '../api';
import { hasResult, toolLabel, toolStatus } from '../tool-calls';
import { ToolResult } from './ToolResult';

/**
 * One tool call: name, time into the call and outcome. Collapsed by default; tapping a call that
 * returned something opens its result.
 */
export const ToolCallCard = memo(function ToolCallCard({
  tool,
  atSeconds,
}: {
  tool: ToolCall;
  /** When it ran, in seconds from the call's start. */
  atSeconds: number | null;
}) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const status = toolStatus(tool.status);
  const expandable = hasResult(tool.result);

  function toggle() {
    haptic.selection();
    setOpen((current) => !current);
  }

  return (
    <View style={styles.card} testID="tool-call">
      <Pressable
        onPress={toggle}
        disabled={!expandable}
        style={styles.head}
        accessibilityRole="button"
        accessibilityState={{ expanded: open, disabled: !expandable }}
        accessibilityHint={expandable ? (open ? 'Hides what it returned' : 'Shows what it returned') : undefined}
        testID="tool-call-toggle"
      >
        <Icon name="tools" size={16} color="textMuted" />
        <View style={styles.flex}>
          <Text variant="body" weight="medium" numberOfLines={1}>
            {toolLabel(tool.tool_name)}
          </Text>
          {atSeconds != null ? (
            <Text variant="caption" color="textMuted" mono tabular>
              {offsetLabel(atSeconds * 1000)}
            </Text>
          ) : null}
        </View>
        <Badge label={status.label} tone={status.tone} />
        {expandable ? (
          <View style={open && styles.chevronOpen}>
            <Icon name="chevronRight" size={14} color="textMuted" />
          </View>
        ) : null}
      </Pressable>
      {tool.error_code ? (
        <Text variant="footnote" color="critical">
          {`Reason: ${humanize(tool.error_code).toLowerCase()}`}
        </Text>
      ) : null}
      {open ? (
        <View style={styles.divider}>
          <ToolResult result={tool.result} />
        </View>
      ) : null}
    </View>
  );
});

const useStyles = makeStyles((t) => ({
  card: {
    gap: t.space.sm,
    padding: t.space.md,
    marginHorizontal: t.sizes.gutter,
    marginBottom: t.space.sm,
    borderRadius: t.radius.card,
    backgroundColor: t.colors.surface,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, minHeight: 44 },
  flex: { flex: 1 },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  divider: { paddingTop: t.space.sm, borderTopWidth: 1, borderTopColor: t.colors.borderSoft },
}));
