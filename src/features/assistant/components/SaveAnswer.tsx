import { useState } from 'react';
import { ActionSheetIOS, Alert, Platform, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

import { saveAnswer } from '../savedAnswers';
import { track } from '../track';

const CHOICES = ['Only me', 'My organisation', 'Cancel'] as const;

/** Ask who sees the saved answer: only me, or the organisation (each viewer sees what their role allows). */
function chooseVisibility(): Promise<'private' | 'organisation' | null> {
  return new Promise((resolve) => {
    const pick = (index: number) => resolve(index === 0 ? 'private' : index === 1 ? 'organisation' : null);
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: [...CHOICES], cancelButtonIndex: 2, title: 'Save to Reports for…' },
        pick,
      );
      return;
    }
    Alert.alert('Save to Reports for…', 'People see only what their role allows.', [
      { text: CHOICES[0], onPress: () => pick(0) },
      { text: CHOICES[1], onPress: () => pick(1) },
      { text: CHOICES[2], style: 'cancel', onPress: () => pick(2) },
    ]);
  });
}

/** "Save to Reports" under an answer with a table, chart or card (AK09). It opens later with fresh numbers. */
export function SaveAnswer({ messageId }: { messageId: string }) {
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');

  const save = async () => {
    const visibility = await chooseVisibility();
    if (!visibility) return;
    setStatus('saving');
    try {
      await saveAnswer(messageId, visibility);
      haptic.confirm();
      track('assistant_answer_saved', { shared: visibility === 'organisation' });
      setStatus('saved');
    } catch {
      haptic.error();
      setStatus('failed');
    }
  };

  if (status === 'saved') {
    return (
      <Text variant="footnote" color="textMuted" testID="kora-saved" accessibilityLiveRegion="polite">
        Saved to Reports.
      </Text>
    );
  }
  return (
    <View>
      <Button
        title="Save to Reports"
        variant="ghost"
        icon="document"
        loading={status === 'saving'}
        onPress={() => void save()}
        testID="kora-save-answer"
      />
      {status === 'failed' ? (
        <Text variant="footnote" color="critical" accessibilityLiveRegion="polite">
          Couldn&apos;t save that. Try again.
        </Text>
      ) : null}
    </View>
  );
}
