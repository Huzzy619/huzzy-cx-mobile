import { Stack } from 'expo-router';
import { View } from 'react-native';

import { usePageContext } from '@/features/assistant';
import { makeStyles } from '@/theme';
import { Screen, Text } from '@/ui';

import { useDigest } from '../api';
import { stateLine } from '../model';
import { InsightCard } from '../components/InsightCard';

/** The day's digest (AK10): every card this user may see. The insights push opens it. */
export function DailyInsightsScreen() {
  const styles = useStyles();
  const digest = useDigest();
  usePageContext('reports', { summary: 'Daily insights' });

  return (
    <>
      <Stack.Screen options={{ title: 'Daily insights' }} />
      <Screen query={digest}>
        {(data) => (
          <View style={styles.content} testID="insights-digest">
            {data.date ? (
              <Text variant="footnote" color="textMuted">
                Covers {data.date}
              </Text>
            ) : null}
            {data.headline ? (
              <Text variant="title" testID="insights-headline">
                {data.headline}
              </Text>
            ) : null}
            {stateLine(data) ? <Text variant="body">{stateLine(data)}</Text> : null}
            {data.state === 'ready' && !data.explained ? (
              <Text variant="footnote" color="textMuted">
                Showing figures only: Kora couldn’t write explanations for this day.
              </Text>
            ) : null}
            {(data.items ?? []).map((item) => (
              <InsightCard key={item.id} item={item} date={data.date} />
            ))}
          </View>
        )}
      </Screen>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.lg },
}));
