import { View } from 'react-native';
import { BarVisualizer } from '@livekit/react-native';

import { makeStyles, useTheme } from '@/theme';
import { Button, IconButton } from '@/ui/Button';
import { Text } from '@/ui/Text';

import { ShareControl } from '../share/ShareControl';
import { STATE_LABEL, type VoiceState } from './voiceState';
import { useVoicePrefs } from './prefs';
import { useVoiceState, useVoiceStore } from './voiceStore';

/** The visualizer wants LiveKit's agent states; muted looks like listening. */
function agentState(state: VoiceState): 'connecting' | 'listening' | 'thinking' | 'speaking' {
  return state === 'muted' ? 'listening' : state;
}

/**
 * Ask Kora's voice mode where the message box was (ASK-VOICE-UX-20 to 26): LiveKit's bar visualizer, what
 * Kora is doing, captions, mute, "type instead" and end. The conversation, with its cards and plans,
 * stays on screen above.
 */
export function VoicePanel() {
  const styles = useStyles();
  const theme = useTheme();
  const state = useVoiceState();
  const agentTrack = useVoiceStore((s) => s.agentTrack);
  const muted = useVoiceStore((s) => s.muted);
  const userCaption = useVoiceStore((s) => s.userCaption);
  const koraCaption = useVoiceStore((s) => s.koraCaption);
  const end = useVoiceStore((s) => s.end);
  const set = useVoiceStore((s) => s.set);
  const captionsOn = useVoicePrefs((s) => s.captionsOn);
  const saveCaptions = useVoicePrefs((s) => s.save);

  return (
    <View style={styles.panel} testID="kora-voice-panel" accessibilityLabel="Voice mode">
      <View style={styles.visualizer} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <BarVisualizer
          state={agentState(state)}
          barCount={7}
          trackRef={agentTrack ?? undefined}
          options={{ barColor: theme.colors.brandText, minHeight: 0.15, maxHeight: 1, barWidth: 8, barBorderRadius: 4 }}
          style={styles.bars}
        />
      </View>
      <Text variant="bodyLg" weight="semibold" accessibilityLiveRegion="polite" testID="kora-voice-state">
        {STATE_LABEL[state]}
      </Text>
      {captionsOn ? (
        <View style={styles.captions} testID="kora-voice-captions">
          {userCaption ? (
            <Text variant="footnote" color="textMuted" numberOfLines={2}>
              You: {userCaption}
            </Text>
          ) : null}
          {koraCaption ? (
            <Text variant="footnote" numberOfLines={2}>
              {koraCaption}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View style={styles.controls}>
        <IconButton
          icon={muted ? 'micOff' : 'mic'}
          accessibilityLabel={muted ? 'Unmute' : 'Mute'}
          accessibilityState={{ selected: muted }}
          onPress={() => set({ muted: !muted })}
          testID="kora-voice-mute"
        />
        <IconButton
          icon="captions"
          accessibilityLabel={captionsOn ? 'Turn captions off' : 'Turn captions on'}
          accessibilityState={{ selected: captionsOn }}
          onPress={() => void saveCaptions({ captionsOn: !captionsOn }).catch(() => undefined)}
          testID="kora-voice-captions-toggle"
        />
        <ShareControl />
        <Button title="Type instead" variant="secondary" onPress={end} testID="kora-voice-type" />
        <IconButton
          icon="endCall"
          color="critical"
          accessibilityLabel="End voice mode"
          onPress={end}
          testID="kora-voice-end"
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  panel: {
    alignItems: 'center',
    gap: t.space.sm,
    padding: t.space.md,
    borderTopWidth: 1,
    borderColor: t.colors.border,
  },
  visualizer: { height: 72, width: '100%', alignItems: 'center', justifyContent: 'center' },
  bars: { height: 72, width: 160 },
  captions: { minHeight: 36, width: '100%', alignItems: 'center' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg },
}));
