import { useMemo, useRef, useState } from 'react';
import { View, type GestureResponderEvent } from 'react-native';

import { makeStyles } from '@/theme';

import { offsetLabel } from '../api';
import { SKIP_SECONDS } from '../playback';
import { waveformBars } from '../waveform';

const BAR_COUNT = 48;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * The recording's scrubber: tap or drag along the bars to jump. While dragging, the bars follow
 * the finger and the seek happens on release, so the audio doesn't stutter.
 */
export function Waveform({
  seed,
  position,
  duration,
  onSeek,
}: {
  /** The recording id: the same recording always draws the same shape. */
  seed: string;
  position: number;
  duration: number;
  onSeek: (seconds: number) => void;
}) {
  const styles = useStyles();
  const bars = useMemo(() => waveformBars(seed, BAR_COUNT), [seed]);
  const [width, setWidth] = useState(1);
  const [dragFraction, setDragFraction] = useState<number | null>(null);
  // The bar's left edge on screen, so moves are measured from the same place as the first touch.
  const left = useRef(0);
  const enabled = duration > 0;
  const progress = dragFraction ?? (enabled ? clamp01(position / duration) : 0);

  const fractionAt = (event: GestureResponderEvent) => clamp01((event.nativeEvent.pageX - left.current) / width);

  function startDrag(event: GestureResponderEvent) {
    left.current = event.nativeEvent.pageX - event.nativeEvent.locationX;
    setDragFraction(fractionAt(event));
  }

  function endDrag(event: GestureResponderEvent) {
    onSeek(fractionAt(event) * duration);
    setDragFraction(null);
  }

  return (
    <View
      onLayout={(event) => setWidth(Math.max(event.nativeEvent.layout.width, 1))}
      onStartShouldSetResponder={() => enabled}
      onMoveShouldSetResponder={() => enabled}
      onResponderTerminationRequest={() => false}
      onResponderGrant={startDrag}
      onResponderMove={(event) => setDragFraction(fractionAt(event))}
      onResponderRelease={endDrag}
      onResponderTerminate={() => setDragFraction(null)}
      style={styles.wave}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Recording position"
      accessibilityValue={{ text: `${offsetLabel(position * 1000) || '00:00'} of ${offsetLabel(duration * 1000)}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) =>
        onSeek(position + (event.nativeEvent.actionName === 'increment' ? SKIP_SECONDS : -SKIP_SECONDS))
      }
      testID="audio-waveform"
    >
      {bars.map((height, index) => (
        <View
          key={index}
          pointerEvents="none"
          style={[
            styles.bar,
            { height: `${Math.round(height * 100)}%` },
            index / BAR_COUNT < progress && styles.played,
          ]}
        />
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wave: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 2 },
  bar: { flex: 1, borderRadius: t.radius.full, backgroundColor: t.colors.border },
  played: { backgroundColor: t.colors.brand },
}));
