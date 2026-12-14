import { GenerativeUIActivity } from '@copilotkit/react-native/generative-ui';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Card, Section } from '@/ui/Card';
import { IconButton } from '@/ui/Button';
import { Text } from '@/ui/Text';

import { AGENT_ID } from '../useAskChat';
import {
  deleteSavedAnswer,
  openSavedAnswer,
  surfaceMessage,
  useSavedAnswers,
  type OpenedAnswer,
  type SavedAnswer,
} from '../savedAnswers';
import { track } from '../track';

/** "Saved from Ask Kora" on Reports (AK09). Opening one runs it again, as this user, with today's numbers. */
export function SavedAnswers() {
  const saved = useSavedAnswers();
  if (!saved.data?.length) return null;
  return (
    <Section title="Saved from Ask Kora">
      <View testID="saved-answers">
        {saved.data.map((item) => (
          <SavedAnswerRow key={item.id} item={item} />
        ))}
      </View>
    </Section>
  );
}

function SavedAnswerRow({ item }: { item: SavedAnswer }) {
  const styles = useStyles();
  const [opened, setOpened] = useState<OpenedAnswer | null>(null);
  const [state, setState] = useState<'closed' | 'loading' | 'open' | 'failed'>('closed');

  const toggle = async () => {
    haptic.selection();
    if (state === 'open') return setState('closed');
    setState('loading');
    try {
      setOpened(await openSavedAnswer(item.id));
      setState('open');
      track('assistant_saved_answer_opened', { pieces: item.pieces });
    } catch {
      setState('failed');
    }
  };

  const message = opened?.a2ui ? surfaceMessage(opened.a2ui as Parameters<typeof surfaceMessage>[0]) : null;

  return (
    <Card style={styles.row} testID="saved-answer">
      <View style={styles.header}>
        <Pressable
          style={styles.title}
          accessibilityRole="button"
          accessibilityState={{ expanded: state === 'open' }}
          onPress={() => void toggle()}
        >
          <Text variant="headline" numberOfLines={2}>
            {item.title}
          </Text>
          <Text variant="footnote" color="textMuted">
            {item.mine ? 'You' : item.created_by}
            {item.visibility === 'organisation' ? ' · Shared' : ''}
          </Text>
        </Pressable>
        {item.mine ? (
          <IconButton
            icon="close"
            size={18}
            color="textMuted"
            accessibilityLabel={`Remove ${item.title}`}
            onPress={() => {
              haptic.dismiss();
              void deleteSavedAnswer(item.id);
            }}
          />
        ) : null}
      </View>
      {state === 'loading' ? (
        <Text variant="footnote" color="textMuted">
          Getting today&apos;s numbers…
        </Text>
      ) : null}
      {state === 'failed' ? (
        <Text variant="footnote" color="critical">
          Couldn&apos;t open it. Try again.
        </Text>
      ) : null}
      {state === 'open' ? (
        message ? (
          <View testID="saved-answer-surface">
            <GenerativeUIActivity message={message} agent={{ threadId: `saved-${item.id}`, agentId: AGENT_ID }} />
          </View>
        ) : (
          <Text variant="footnote" color="textMuted">
            There&apos;s nothing to show for this right now.
          </Text>
        )
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  row: { gap: t.space.sm, marginBottom: t.space.sm },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm },
  title: { flex: 1, gap: 2 },
}));
