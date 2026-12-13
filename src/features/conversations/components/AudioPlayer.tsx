import { useAudioPlayerStatus } from 'expo-audio';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Icon, IconButton, Text } from '@/ui';

import { offsetLabel, type Recording } from '../api';
import { SKIP_SECONDS, type Playback } from '../playback';
import { Waveform } from './Waveform';

function clock(seconds: number): string {
  return offsetLabel(seconds * 1000) || '00:00';
}

/** Length from the loaded audio, else what the API knew; 0 when neither knows yet. */
export function knownDuration(statusDuration: number, recording: Recording | undefined): number {
  return statusDuration || recording?.duration_seconds || 0;
}

/**
 * MOB-CMP-24, the call recording: a waveform you can tap or drag to jump, back/forward 10 s and
 * playback speed. The audio itself lives in useRecordingPlayback so the transcript can seek it.
 */
export function AudioPlayer({ playback }: { playback: Playback }) {
  const styles = useStyles();
  const theme = useTheme();
  const status = useAudioPlayerStatus(playback.player);
  const { recording } = playback;
  if (!recording) return null;

  const duration = knownDuration(status.duration, recording);
  const busy = playback.loading || (status.playing && status.isBuffering);

  return (
    <View style={styles.card} testID="audio-player">
      <View style={styles.head}>
        <View style={styles.badge}>
          <Icon name="mic" size={14} color="brandText" />
        </View>
        <View style={styles.flex}>
          <Text variant="body" weight="medium">
            Call recording
          </Text>
          <Text variant="caption" color="textMuted" tabular>
            {duration ? clock(duration) : 'Length shows once it loads'}
          </Text>
        </View>
      </View>

      <Waveform seed={recording.id} position={status.currentTime} duration={duration} onSeek={playback.playFrom} />
      <View style={styles.times}>
        <Text variant="caption" color="textMuted" mono tabular>
          {clock(status.currentTime)}
        </Text>
        <Text variant="caption" color="textMuted" mono tabular>
          {duration ? clock(duration) : '--:--'}
        </Text>
      </View>

      <View style={styles.controls}>
        <Pressable
          onPress={playback.cycleRate}
          style={styles.side}
          accessibilityRole="button"
          accessibilityLabel={`Playback speed ${playback.rate} times`}
          testID="audio-rate"
        >
          <Text variant="footnote" weight="semibold" tabular>
            {`${playback.rate}×`}
          </Text>
        </Pressable>
        <IconButton
          icon="skipBack"
          size={26}
          color={playback.loaded ? 'textPrimary' : 'textMuted'}
          disabled={!playback.loaded}
          onPress={() => playback.skip(-SKIP_SECONDS)}
          accessibilityLabel={`Back ${SKIP_SECONDS} seconds`}
          testID="audio-back"
        />
        <Pressable
          onPress={() => void playback.toggle()}
          style={styles.play}
          accessibilityRole="button"
          accessibilityLabel={status.playing ? 'Pause recording' : 'Play recording'}
          testID="audio-play"
        >
          {busy ? (
            <ActivityIndicator color={theme.colors.onBrand} />
          ) : (
            <Icon name={status.playing ? 'pause' : 'play'} size={24} color="onBrand" />
          )}
        </Pressable>
        <IconButton
          icon="skipForward"
          size={26}
          color={playback.loaded ? 'textPrimary' : 'textMuted'}
          disabled={!playback.loaded}
          onPress={() => playback.skip(SKIP_SECONDS)}
          accessibilityLabel={`Forward ${SKIP_SECONDS} seconds`}
          testID="audio-forward"
        />
        {/* Balances the speed button so play stays centred. */}
        <View style={styles.side} />
      </View>

      {playback.error ? (
        <Text variant="footnote" color="critical">
          {playback.error}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.sm, padding: t.space.lg, borderRadius: t.radius.card, backgroundColor: t.colors.surface },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  badge: {
    width: 32,
    height: 32,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.sunken,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: 56, height: 44, alignItems: 'center', justifyContent: 'center' },
  play: {
    width: 56,
    height: 56,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
