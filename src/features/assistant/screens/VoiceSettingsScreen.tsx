import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { ApiError } from '@/api';
import { makeStyles, useTheme } from '@/theme';
import { Button, Card, Icon, Text, toast } from '@/ui';

import { listVoices, playClip, stopClip, useVoicePrefs, type VoiceChoice } from '../voice/prefs';

/** Settings → Ask Kora voice (AK22): your voice, captions, and the welcome again. Yours alone. */
export function VoiceSettingsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const { loaded, voiceId, captionsOn, welcomeSeen, load, save } = useVoicePrefs();
  const [voices, setVoices] = useState<VoiceChoice[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void Promise.all([load(), listVoices().then(setVoices)]).catch(() => setFailed(true));
    return stopClip;
  }, [load]);

  const change = async (patch: Parameters<typeof save>[0], saved: string) => {
    try {
      await save(patch);
      toast({ kind: 'success', message: saved });
    } catch (caught) {
      toast({ kind: 'error', message: caught instanceof ApiError ? caught.message : 'Could not save that.' });
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Ask Kora voice' }} />
      <View style={styles.content} testID="kora-voice-settings">
        <Text variant="footnote" color="textMuted">
          How Kora sounds when you talk to it. These are yours alone.
        </Text>
        {failed ? (
          <Text variant="body" color="critical" accessibilityRole="alert">
            Voice settings could not be loaded.
          </Text>
        ) : null}
        <Card>
          <View accessibilityRole="radiogroup" accessibilityLabel="Kora's voice">
            {voices.map((voice) => {
              const selected = loaded && voiceId === voice.id;
              return (
                <Pressable
                  key={voice.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected, disabled: !loaded }}
                  disabled={!loaded}
                  testID={`kora-voice-option-${voice.id}`}
                  style={styles.option}
                  onPress={() => {
                    playClip(`/assistant/voice/voices/${voice.id}/sample`);
                    if (voice.id !== voiceId) void change({ voiceId: voice.id }, 'Voice saved.');
                  }}
                >
                  <View style={styles.flex}>
                    <Text variant="body" weight="semibold">
                      {voice.name}
                    </Text>
                    <Text variant="footnote" color="textMuted">
                      {voice.character}
                    </Text>
                  </View>
                  {selected ? <Icon name="check" size={18} /> : null}
                </Pressable>
              );
            })}
          </View>
        </Card>
        <View style={styles.setting}>
          <Text variant="body" style={styles.flex}>
            Show live captions in voice mode
          </Text>
          <Switch
            value={captionsOn}
            disabled={!loaded}
            onValueChange={(on) => void change({ captionsOn: on }, on ? 'Captions are on.' : 'Captions are off.')}
            trackColor={{ true: theme.colors.brandText }}
            testID="kora-captions-setting"
          />
        </View>
        <View style={styles.setting}>
          <Text variant="body" style={styles.flex}>
            {welcomeSeen
              ? 'Hear the welcome and choose again the next time you talk to Kora.'
              : 'You will see the welcome the next time you talk to Kora.'}
          </Text>
          <Button
            title="Show again"
            variant="secondary"
            disabled={!loaded || !welcomeSeen}
            onPress={() => void change({ welcomeSeen: false }, 'The welcome will show again.')}
            testID="kora-voice-replay-welcome"
          />
        </View>
      </View>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.space.lg, gap: t.space.lg },
  flex: { flex: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.md },
  setting: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
}));
