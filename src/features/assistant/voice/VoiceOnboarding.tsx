import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/icons';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

import { listVoices, playClip, stopClip, useVoicePrefs, type VoiceChoice } from './prefs';
import { useVoiceStore } from './voiceStore';

const EXPECT: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'mic',
    title: 'Your microphone',
    text: 'It is on only while this screen says Listening. Mute it any time, or end voice mode to turn it off.',
  },
  {
    icon: 'lock',
    title: 'What is kept',
    text: 'Your words are turned into text and saved in this conversation, like anything you type. The audio itself is not saved.',
  },
  {
    icon: 'speaker',
    title: 'What to expect',
    text: 'Kora talks back, shows cards and plans on screen, and asks you to confirm before it changes anything that matters. Talk over it to stop it.',
  },
];

/**
 * The first time someone uses voice mode (AK22): Kora introduces itself and says it is going live, a page says
 * what to expect (privacy, the microphone), and on OK a second step lets them hear each voice before pressing
 * Start. Their choice is saved for them only.
 */
export function VoiceOnboarding({ onDone }: { onDone: () => void }) {
  const styles = useStyles();
  const save = useVoicePrefs((s) => s.save);
  const saved = useVoicePrefs((s) => s.voiceId);
  const [step, setStep] = useState<'welcome' | 'voices'>('welcome');
  const [voices, setVoices] = useState<VoiceChoice[]>([]);
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);

  // Kora introduces itself as soon as the sheet is up.
  useEffect(() => {
    playClip('/assistant/voice/intro/welcome');
    return stopClip;
  }, []);

  const cancel = () => {
    stopClip();
    useVoiceStore.getState().end();
  };

  const ok = async () => {
    setStep('voices');
    try {
      const list = await listVoices();
      setVoices(list);
      setIndex(
        Math.max(
          0,
          list.findIndex((v) => v.id === saved),
        ),
      );
      playClip('/assistant/voice/intro/choose');
    } catch {
      setFailed(true);
    }
  };

  const go = (to: number) => {
    if (voices.length === 0) return;
    const next = (to + voices.length) % voices.length;
    setIndex(next);
    playClip(`/assistant/voice/voices/${voices[next].id}/sample`);
  };

  const start = async () => {
    stopClip();
    try {
      await save({ voiceId: voices[index]?.id, welcomeSeen: true });
      onDone();
    } catch {
      setFailed(true);
    }
  };

  const voice = voices[index];

  return (
    <Sheet
      visible
      onClose={cancel}
      title={step === 'welcome' ? 'Kora is going live' : "Choose Kora's voice"}
      testID="kora-voice-onboarding"
    >
      {step === 'welcome' ? (
        <View style={styles.body}>
          <Text variant="body" color="textMuted">
            Talk to Kora the way you would to a colleague. It can do everything it does when you type, and more.
          </Text>
          {EXPECT.map((item) => (
            <View key={item.title} style={styles.row}>
              <Icon name={item.icon} size={20} color="textMuted" />
              <Text variant="body" style={styles.flex}>
                <Text variant="body" weight="semibold">
                  {item.title}.{' '}
                </Text>
                {item.text}
              </Text>
            </View>
          ))}
          <View style={styles.buttons}>
            <Button title="Not now" variant="secondary" onPress={cancel} testID="kora-voice-welcome-cancel" />
            <Button title="OK" onPress={ok} testID="kora-voice-welcome-ok" />
          </View>
        </View>
      ) : (
        <View style={styles.body}>
          <Text variant="body" color="textMuted">
            Use the arrows to hear each one. You can change it later in settings.
          </Text>
          {failed ? (
            <Text variant="body" color="critical" accessibilityRole="alert">
              Voices could not be loaded. Close this and try again.
            </Text>
          ) : (
            <View style={styles.picker}>
              <Button title="‹" variant="secondary" onPress={() => go(index - 1)} accessibilityLabel="Previous voice" />
              <View style={styles.choice} accessibilityLiveRegion="polite" testID="kora-voice-choice">
                <Text variant="title">{voice?.name ?? '…'}</Text>
                <Text variant="footnote" color="textMuted">
                  {voice?.character}
                </Text>
                <Text variant="caption" color="textMuted">
                  {voices.length ? `${index + 1} of ${voices.length}` : ''}
                </Text>
              </View>
              <Button title="›" variant="secondary" onPress={() => go(index + 1)} accessibilityLabel="Next voice" />
            </View>
          )}
          <View style={styles.buttons}>
            <Button title="Cancel" variant="secondary" onPress={cancel} />
            <Button title="Start" onPress={start} disabled={!voice || failed} testID="kora-voice-start" />
          </View>
        </View>
      )}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md, padding: t.space.md },
  row: { flexDirection: 'row', gap: t.space.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
  picker: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.sm },
  choice: { alignItems: 'center', flex: 1, gap: t.space.xs },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: t.space.sm },
}));
