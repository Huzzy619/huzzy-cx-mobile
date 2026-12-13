import { useAudioPlayerStatus } from 'expo-audio';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { FloatingBar, IconButton, Text } from '@/ui';

import { offsetLabel } from '../api';
import { SKIP_SECONDS, type Playback } from '../playback';
import { knownDuration } from './AudioPlayer';

/**
 * Keeps play/pause in reach once the full player has scrolled away, e.g. while following the
 * transcript. Floats on glass (iOS 26) or a tonal surface (Android) via FloatingBar.
 */
export function MiniPlayer({ playback }: { playback: Playback }) {
  const styles = useStyles();
  const status = useAudioPlayerStatus(playback.player);
  const duration = knownDuration(status.duration, playback.recording);
  const position = `${offsetLabel(status.currentTime * 1000) || '00:00'} / ${offsetLabel(duration * 1000) || '--:--'}`;

  return (
    <FloatingBar style={styles.bar} testID="mini-player">
      <IconButton
        icon={status.playing ? 'pause' : 'play'}
        onPress={() => void playback.toggle()}
        accessibilityLabel={status.playing ? 'Pause recording' : 'Play recording'}
        testID="mini-play"
      />
      <View style={styles.label}>
        <Text variant="footnote" weight="medium">
          Call recording
        </Text>
        <Text variant="caption" color="textMuted" mono tabular>
          {position}
        </Text>
      </View>
      <IconButton
        icon="skipBack"
        onPress={() => playback.skip(-SKIP_SECONDS)}
        accessibilityLabel={`Back ${SKIP_SECONDS} seconds`}
      />
    </FloatingBar>
  );
}

const useStyles = makeStyles((t) => ({
  bar: { position: 'absolute', left: t.sizes.gutter, right: t.sizes.gutter, bottom: t.space.xl },
  label: { flex: 1, paddingHorizontal: t.space.xs },
}));
