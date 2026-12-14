import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAskStore, ASK_ABOUT_LABEL } from '@/features/assistant';
import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Badge, Button, Card, IconButton, Sparkline, Text } from '@/ui';

import { sendFeedback, type InsightItem } from '../api';
import { askAboutQuestion, planQuestion } from '../model';

const SEVERITY = { high: 'High', medium: 'Medium', info: 'Info' } as const;
const TONE = { high: 'critical', medium: 'degraded', info: 'neutral' } as const;

/** One daily insight (ASK-INS-10): what changed, likely drivers, a trend and next steps. */
export function InsightCard({ item, date, compact }: { item: InsightItem; date?: string | null; compact?: boolean }) {
  const styles = useStyles();
  const router = useRouter();
  const [vote, setVote] = useState<boolean | null>(item.my_feedback ?? null);
  const plan = planQuestion(item);
  const series = (item.figures.series as number[] | undefined)?.filter((n) => Number.isFinite(n)) ?? [];

  const ask = (question: string) => {
    haptic.selection();
    useAskStore.getState().setDraft(question);
    router.push('/ask-sheet');
  };

  const record = (useful: boolean) => {
    haptic.selection();
    setVote(useful);
    sendFeedback(item.id, useful).catch(() => {
      haptic.error();
      setVote(item.my_feedback ?? null);
    });
  };

  return (
    <Card style={styles.card} testID="insight-card">
      <View style={styles.header}>
        <Text variant="bodyLg" weight="semibold" style={styles.headline}>
          {item.headline}
        </Text>
        <Badge
          label={item.positive ? 'Good news' : (SEVERITY[item.severity as keyof typeof SEVERITY] ?? item.severity)}
          tone={item.positive ? 'verified' : (TONE[item.severity as keyof typeof TONE] ?? 'neutral')}
        />
      </View>
      {item.summary ? <Text variant="body">{item.summary}</Text> : null}
      {series.length > 1 ? <Sparkline points={series} /> : null}
      {!compact && item.drivers.length ? (
        <View style={styles.list}>
          <Text variant="footnote" color="textMuted">
            Likely drivers
          </Text>
          {item.drivers.map((driver) => (
            <Text key={String(driver.text)} variant="body">
              • {String(driver.text)}
            </Text>
          ))}
        </View>
      ) : null}
      {!compact && item.actions.length ? (
        <View style={styles.list}>
          <Text variant="footnote" color="textMuted">
            Next steps
          </Text>
          {item.actions.map((action) => (
            <Text key={String(action.text)} variant="body">
              • {String(action.text)}
            </Text>
          ))}
        </View>
      ) : null}
      {compact ? null : (
        <View style={styles.actions}>
          <Button
            title={ASK_ABOUT_LABEL}
            variant="secondary"
            onPress={() => ask(askAboutQuestion(item, date))}
            testID="insight-ask"
          />
          {plan ? <Button title="Draft plan" variant="ghost" onPress={() => ask(plan)} testID="insight-plan" /> : null}
          <View style={styles.votes}>
            <IconButton
              icon="thumbsUp"
              accessibilityLabel="Useful"
              accessibilityState={{ selected: vote === true }}
              onPress={() => record(true)}
              testID="insight-useful"
            />
            <IconButton
              icon="thumbsDown"
              accessibilityLabel="Not useful"
              accessibilityState={{ selected: vote === false }}
              onPress={() => record(false)}
              testID="insight-not-useful"
            />
          </View>
        </View>
      )}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.sm, padding: t.space.lg },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm },
  headline: { flex: 1 },
  list: { gap: t.space.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.sm },
  votes: { flexDirection: 'row', marginLeft: 'auto' },
}));
