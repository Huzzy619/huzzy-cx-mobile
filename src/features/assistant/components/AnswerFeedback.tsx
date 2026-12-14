import { useState } from 'react';
import { View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Button, IconButton } from '@/ui/Button';
import { Text } from '@/ui/Text';

import { rateAnswer, type FeedbackReason } from '../api';
import { track } from '../track';

const REASONS: { key: FeedbackReason; label: string }[] = [
  { key: 'wrong_numbers', label: 'Wrong numbers' },
  { key: 'not_what_i_asked', label: 'Not what I asked' },
  { key: 'too_slow', label: 'Too slow' },
  { key: 'other', label: 'Other' },
];

/** Helpful / not helpful under an answer, with an optional reason (ASK-UX-23). */
export function AnswerFeedback({ messageId, page }: { messageId: string; page: string | null }) {
  const styles = useStyles();
  const [rating, setRating] = useState<'up' | 'down' | null>(null);
  const [askReason, setAskReason] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saved' | 'failed'>('idle');

  const rate = async (next: 'up' | 'down', reason?: FeedbackReason) => {
    setRating(next);
    setStatus('idle');
    haptic.selection();
    try {
      await rateAnswer(messageId, next, reason);
      track('assistant_answer_rated', { rating: next, reason: reason ?? null, page });
      setStatus('saved');
    } catch {
      setStatus('failed');
    }
  };

  return (
    <View style={styles.root} testID="kora-feedback">
      <View style={styles.row}>
        <IconButton
          icon="thumbsUp"
          size={18}
          color={rating === 'up' ? 'brandText' : 'textMuted'}
          accessibilityLabel="Helpful"
          accessibilityState={{ selected: rating === 'up' }}
          onPress={() => {
            setAskReason(false);
            void rate('up');
          }}
        />
        <IconButton
          icon="thumbsDown"
          size={18}
          color={rating === 'down' ? 'brandText' : 'textMuted'}
          accessibilityLabel="Not helpful"
          accessibilityState={{ selected: rating === 'down' }}
          onPress={() => {
            setAskReason(true);
            void rate('down');
          }}
        />
        <Text variant="footnote" color="textMuted" accessibilityLiveRegion="polite">
          {status === 'saved' ? 'Thanks for the feedback.' : status === 'failed' ? "Couldn't save that." : ''}
        </Text>
      </View>
      {askReason ? (
        <View style={styles.reasons}>
          {REASONS.map((reason) => (
            <Button
              key={reason.key}
              title={reason.label}
              variant="ghost"
              onPress={() => {
                setAskReason(false);
                void rate('down', reason.key);
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
}));
