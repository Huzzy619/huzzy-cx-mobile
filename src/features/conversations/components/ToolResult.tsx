import { useState } from 'react';
import { View } from 'react-native';

import { maskPII } from '@/core/pii';
import { makeStyles } from '@/theme';
import { SegmentedControl, Text } from '@/ui';

import { ResultFields } from './ResultFields';

type ResultView = 'fields' | 'json';

const RESULT_VIEWS: { value: ResultView; label: string }[] = [
  { value: 'fields', label: 'Fields' },
  { value: 'json', label: 'JSON' },
];

/**
 * What a tool returned: readable fields by default, raw JSON one tap away. Used by the Tools tab
 * and by tool steps on the timeline.
 */
export function ToolResult({ result }: { result: unknown }) {
  const styles = useStyles();
  const [view, setView] = useState<ResultView>('fields');
  return (
    <View style={styles.result} testID="tool-call-result">
      <Text variant="caption" weight="semibold" color="textMuted">
        WHAT IT RETURNED
      </Text>
      <SegmentedControl segments={RESULT_VIEWS} value={view} onChange={setView} />
      {view === 'fields' ? (
        <ResultFields value={result} />
      ) : (
        <View style={styles.code}>
          <Text variant="caption" mono>
            {maskPII(JSON.stringify(result, null, 2))}
          </Text>
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  result: { gap: t.space.sm },
  code: { padding: t.space.sm, borderRadius: t.radius.control, backgroundColor: t.colors.sunken },
}));
