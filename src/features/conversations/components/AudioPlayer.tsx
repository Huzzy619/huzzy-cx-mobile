import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles, useTheme } from '@/theme';
import { Icon, Text } from '@/ui';

import { offsetLabel, playbackUrl, type Recording } from '../api';

const RATES = [1, 1.25, 1.5, 2] as const;

/**
 * MOB-CMP-24: streams the recording from a short-lived signed URL fetched on first play (never
 * downloaded or cached). Speed, scrub by tapping the bar, ±15s. Stops when the screen closes;
 * no background audio (v1).
 */
export function AudioPlayer({
  interactionId,
  recording,
  onTime,
}: {
  interactionId: string;
  recording: Recording;
  onTime?: (ms: number) => void;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [rate, setRate] = useState<(typeof RATES)[number]>(1);
  const [width, setWidth] = useState(1);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }).catch(() => undefined);
  }, []);

  useEffect(() => {
    onTime?.(Math.round(status.currentTime * 1000));
  }, [status.currentTime, onTime]);

  const duration = status.duration || recording.duration_seconds || 0;
  const progress = duration ? Math.min(status.currentTime / duration, 1) : 0;

  async function toggle() {
    haptic.selection();
    if (status.playing) {
      player.pause();
      return;
    }
    if (!loaded) {
      setLoading(true);
      setFailed(null);
      try {
        const { url } = await playbackUrl(interactionId, recording.id);
        player.replace({ uri: url });
        setLoaded(true);
      } catch (error) {
        setFailed(error instanceof Error ? error.message : 'The recording could not be loaded.');
        setLoading(false);
        return;
      }
      setLoading(false);
    }
    player.play();
  }

  function seek(seconds: number) {
    if (!loaded || !duration) return;
    void player.seekTo(Math.max(0, Math.min(duration, seconds)));
  }

  return (
    <View style={styles.card} testID="audio-player">
      <View style={styles.row}>
        <Pressable
          onPress={() => void toggle()}
          style={styles.play}
          accessibilityRole="button"
          accessibilityLabel={status.playing ? 'Pause recording' : 'Play recording'}
          testID="audio-play"
        >
          {loading || (status.playing && status.isBuffering) ? (
            <ActivityIndicator color={theme.colors.onBrand} />
          ) : (
            <Icon name={status.playing ? 'pause' : 'play'} size={20} color="onBrand" />
          )}
        </Pressable>
        <View style={styles.track}>
          <Pressable
            onLayout={(e) => setWidth(Math.max(e.nativeEvent.layout.width, 1))}
            onPress={(e) => seek((e.nativeEvent.locationX / width) * duration)}
            style={styles.bar}
            accessibilityRole="adjustable"
            accessibilityLabel="Playback position"
            accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(status.currentTime) }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) =>
              seek(status.currentTime + (e.nativeEvent.actionName === 'increment' ? 15 : -15))
            }
          >
            <View style={styles.rail}>
              <View style={[styles.fill, { width: `${progress * 100}%` }]} />
            </View>
          </Pressable>
          <View style={styles.times}>
            <Text variant="caption" color="textMuted" mono tabular>
              {offsetLabel(status.currentTime * 1000) || '00:00'}
            </Text>
            <Text variant="caption" color="textMuted" mono tabular>
              {duration ? offsetLabel(duration * 1000) : '--:--'}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => {
            const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
            setRate(next);
            player.setPlaybackRate(next);
          }}
          style={styles.rate}
          accessibilityRole="button"
          accessibilityLabel={`Playback speed ${rate}x`}
          testID="audio-rate"
        >
          <Text variant="footnote" weight="medium" tabular>
            {`${rate}×`}
          </Text>
        </Pressable>
      </View>
      {failed ? (
        <Text variant="footnote" color="critical">
          {failed}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.sm, padding: t.space.md, borderRadius: t.radius.card, backgroundColor: t.colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  play: {
    width: 44,
    height: 44,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: { flex: 1, gap: t.space.xs },
  bar: { height: 24, justifyContent: 'center' },
  rail: { height: 4, borderRadius: 2, backgroundColor: t.colors.borderSoft, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: t.colors.brand },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  rate: { minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
}));
