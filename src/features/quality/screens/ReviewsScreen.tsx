import { Stack, useRouter } from 'expo-router';
import { View } from 'react-native';

import { humanize, timeAgo } from '@/core/format';
import { makeStyles } from '@/theme';
import { Badge, ListRow, Screen } from '@/ui';

import { useReviews } from '../api';
import { reviewLine, scoreText } from '../model';

/** Quality reviews (M11): every review for supervisors and QA, an agent's own from Me. */
export function ReviewsScreen({ title = 'Quality reviews' }: { title?: string }) {
  const styles = useStyles();
  const router = useRouter();
  const query = useReviews();

  return (
    <>
      <Stack.Screen options={{ title }} />
      <Screen
        query={query}
        isEmpty={(rows) => rows.length === 0}
        empty={{ title: 'No reviews yet', body: 'Graded conversations show up here.' }}
      >
        {(rows) => (
          <View style={styles.content}>
            <View style={styles.group} testID="reviews">
              {rows.map((review, index) => (
                <ListRow
                  key={review.id}
                  title={`${review.rubric_key ? `${humanize(review.rubric_key)} · ` : ''}${timeAgo(review.graded_at ?? review.created_at)}`}
                  subtitle={reviewLine(review)}
                  trailing={<Badge label={scoreText(review)} tone={review.total_score == null ? 'neutral' : 'info'} />}
                  chevron
                  onPress={() => router.push(`/quality/${review.id}`)}
                  separator={index < rows.length - 1}
                  testID={`review-${review.id}`}
                />
              ))}
            </View>
          </View>
        )}
      </Screen>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
}));
