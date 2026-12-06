import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ApiError } from '@/api/errors';
import { timeAgo } from '@/core/format';
import { usePersona } from '@/stores/session';
import { makeStyles } from '@/theme';
import { BarList, Button, Card, Input, ListRow, ProvenanceLabel, Screen, Section, Text, toast } from '@/ui';

import { useReview, useReviewActions, type AckDecision } from '../api';
import { ackText, breakdown, notesOf, scoreText } from '../model';

const failed = (error: unknown) =>
  toast({ kind: 'error', message: error instanceof ApiError ? error.message : 'Try again in a moment.' });

/** One review: score and criteria, notes; the agent acknowledges or disputes, reviewers add notes. */
export function ReviewScreen({ id }: { id: string }) {
  const styles = useStyles();
  const router = useRouter();
  const persona = usePersona();
  const query = useReview(id);
  const { acknowledge, addNote } = useReviewActions(id);
  const [note, setNote] = useState('');
  const isReviewer = persona !== 'agent';

  const ack = async (decision: AckDecision) => {
    try {
      await acknowledge.mutateAsync({ decision, note: note.trim() });
      setNote('');
      toast({
        kind: 'success',
        message: decision === 'acknowledged' ? 'Acknowledged' : 'Dispute sent to your reviewer',
      });
    } catch (error) {
      failed(error);
    }
  };

  const saveNote = async () => {
    try {
      await addNote.mutateAsync(note.trim());
      setNote('');
    } catch (error) {
      failed(error);
    }
  };

  return (
    <Screen query={query}>
      {(review) => {
        const notes = notesOf(review);
        return (
          <View style={styles.content}>
            <Stack.Screen options={{ title: 'Review' }} />
            <Card style={styles.card} testID="review-score">
              <View style={styles.row}>
                <Text variant="footnote" color="ai" style={styles.flex}>
                  Score
                </Text>
                <ProvenanceLabel kind="ai" />
              </View>
              <Text variant="metric" tabular>
                {scoreText(review)}
              </Text>
              <Text variant="footnote" color="textMuted">
                {`${review.customer_name || 'Customer'} · ${timeAgo(review.interaction_started_at ?? review.created_at)}`}
              </Text>
              {ackText(review) ? (
                <Text variant="footnote" color="textSecondary">
                  {review.dispute_note ? `${ackText(review)}: ${review.dispute_note}` : ackText(review)}
                </Text>
              ) : null}
            </Card>

            <Section title="Criteria">
              <Card style={styles.card}>
                <BarList items={breakdown(review)} tone="ai" empty="No criteria scored." testID="review-criteria" />
              </Card>
            </Section>

            {notes.length ? (
              <Section title="Notes">
                <View style={styles.group}>
                  {notes.map((item, index) => (
                    <ListRow
                      key={`${item.created_at}-${index}`}
                      title={item.body}
                      subtitle={`${item.author_name || 'Reviewer'}${item.created_at ? ` · ${timeAgo(item.created_at)}` : ''}`}
                      separator={index < notes.length - 1}
                    />
                  ))}
                </View>
              </Section>
            ) : null}

            {review.can_acknowledge || isReviewer ? (
              <Input
                label={review.can_acknowledge ? 'Anything to add? (optional)' : 'Add a note'}
                value={note}
                onChangeText={setNote}
                maxLength={4000}
                multiline
                testID="review-note"
              />
            ) : null}
            {review.can_acknowledge ? (
              <View style={styles.actions}>
                <Button
                  title="Acknowledge"
                  loading={acknowledge.isPending}
                  onPress={() => ack('acknowledged')}
                  testID="review-ack"
                />
                <Button
                  title="Dispute"
                  variant="secondary"
                  disabled={!note.trim() || acknowledge.isPending}
                  onPress={() => ack('disputed')}
                  testID="review-dispute"
                />
              </View>
            ) : isReviewer ? (
              <Button
                title="Add note"
                variant="secondary"
                disabled={!note.trim()}
                loading={addNote.isPending}
                onPress={saveNote}
                testID="review-add-note"
              />
            ) : null}

            <Button
              title="Open the conversation"
              variant="ghost"
              onPress={() => router.push(`/conversations/${review.interaction_id}`)}
            />
          </View>
        );
      }}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.xl },
  card: { gap: t.space.xs, padding: t.space.lg },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
  actions: { gap: t.space.sm },
}));
