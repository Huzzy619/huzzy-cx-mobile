import { useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';

import { makeStyles } from '@/theme';
import { Text } from '@/ui';

import { SPEAKER_LABEL, useTranscript } from '../transcript';

/** Within this distance of the bottom counts as "at the live edge". */
const FOLLOW_THRESHOLD = 48;

export function isAtLiveEdge({ contentOffset, contentSize, layoutMeasurement }: NativeScrollEvent): boolean {
  return contentSize.height - (contentOffset.y + layoutMeasurement.height) <= FOLLOW_THRESHOLD;
}

/**
 * The live transcript (M09, MOB-CMP-27): new lines appear at the bottom and the view follows
 * them, unless the reader scrolled up; then a "Jump to live" pill brings them back.
 */
export function TranscriptView({ testID = 'live-transcript' }: { testID?: string }) {
  const styles = useStyles();
  const lines = useTranscript((s) => s.lines);
  const scroll = useRef<ScrollViewInstance>(null);
  const [following, setFollowing] = useState(true);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => setFollowing(isAtLiveEdge(event.nativeEvent));
  const jumpToLive = () => {
    setFollowing(true);
    scroll.current?.scrollToEnd({ animated: true });
  };

  return (
    <View style={styles.wrap} testID={testID}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.content}
        onScroll={onScroll}
        scrollEventThrottle={100}
        onContentSizeChange={() => following && scroll.current?.scrollToEnd({ animated: true })}
      >
        {lines.length === 0 ? (
          <Text variant="footnote" color="textMuted" style={styles.empty}>
            The transcript appears here as people speak.
          </Text>
        ) : (
          lines.map((line) => (
            <View key={line.id} style={styles.line}>
              <Text variant="caption" color="textMuted">
                {SPEAKER_LABEL[line.speaker]}
              </Text>
              <Text variant="body" color={line.final ? 'textPrimary' : 'textSecondary'}>
                {line.text}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
      {following ? null : (
        <Pressable onPress={jumpToLive} style={styles.pill} accessibilityRole="button" testID="jump-to-live">
          <Text variant="footnote" color="onBrand">
            Jump to live
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { flex: 1 },
  content: { padding: t.space.md, gap: t.space.md },
  empty: { textAlign: 'center', marginTop: t.space.lg },
  line: { gap: 2 },
  pill: {
    position: 'absolute',
    bottom: t.space.md,
    alignSelf: 'center',
    paddingHorizontal: t.space.lg,
    paddingVertical: t.space.sm,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.brand,
  },
}));
