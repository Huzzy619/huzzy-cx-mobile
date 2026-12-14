import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Button, Section, Text } from '@/ui';

import { useDigest } from '../api';
import { stateLine, topCards } from '../model';
import { InsightCard } from './InsightCard';

/** Home's "Today's insights": the headline and the top three cards (AK10). Hidden when there's nothing to say. */
export function InsightsStrip() {
  const styles = useStyles();
  const router = useRouter();
  const digest = useDigest();
  const data = digest.data;
  if (!data) return null;
  const items = data.items ?? [];
  const line = stateLine(data);
  if (data.state !== 'ready' && !line) return null;
  if (data.state === 'off' && !data.can_configure) return null;

  return (
    <Section title="Today’s insights">
      <View style={styles.content} testID="home-insights">
        {data.headline ? (
          <Text variant="body" weight="semibold" testID="home-insights-headline">
            {data.headline}
          </Text>
        ) : null}
        {line ? (
          <Text variant="footnote" color="textMuted">
            {line}
          </Text>
        ) : null}
        {topCards(items).map((item) => (
          <InsightCard key={item.id} item={item} date={data.date} compact />
        ))}
        {items.length ? (
          <Button
            title="See all insights"
            variant="ghost"
            onPress={() => {
              haptic.selection();
              // Typed routes list this screen after the next dev build.
              router.push('/reports/insights' as Href);
            }}
            testID="home-insights-all"
          />
        ) : null}
      </View>
    </Section>
  );
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.sm },
}));
