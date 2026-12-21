import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';

import { makeStyles } from '@/theme';
import { Button } from '@/ui/Button';
import { measureMarks } from '@/ui/koraMarks';
import { Text } from '@/ui/Text';

import { usePageContextStore } from '../pageContext';
import { selectInBox } from './area';
import { boxFromDrag, isUsableBox, type Box, type Point } from './frameMath';
import { useShareStore } from './shareStore';

/**
 * Drag a box over the screen under the Ask Kora sheet (AK19, ASK-VOICE-65). On release the rows and charts
 * the box touches become a chip on the next message, and the sheet comes back. The picture of the area
 * needs a native view-capture module, so for now only the records go (see AK19 §14).
 */
export function AreaOverlay() {
  const selecting = useShareStore((s) => s.selecting);
  return selecting ? <Selecting /> : null;
}

function Selecting() {
  const styles = useStyles();
  const router = useRouter();
  const window = useWindowDimensions();
  const [box, setBox] = useState<Box | null>(null);
  const [from, setFrom] = useState<Point | null>(null);

  const finish = async (final: Box) => {
    const area = isUsableBox(final) ? selectInBox(await measureMarks(), final) : null;
    usePageContextStore.getState().setArea(area);
    useShareStore.getState().endSelecting();
    router.push('/ask-sheet');
  };
  const cancel = () => {
    useShareStore.getState().endSelecting();
    router.push('/ask-sheet');
  };

  const point = (event: GestureResponderEvent): Point => ({
    x: event.nativeEvent.pageX,
    y: event.nativeEvent.pageY,
  });

  return (
    <View
      style={styles.root}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(event) => {
        setFrom(point(event));
        setBox(null);
      }}
      onResponderMove={(event) => from && setBox(boxFromDrag(from, point(event), window))}
      onResponderRelease={(event) => {
        if (!from) return;
        const final = boxFromDrag(from, point(event), window);
        setFrom(null);
        void finish(final);
      }}
      testID="kora-area-overlay"
    >
      <View style={styles.scrim} pointerEvents="none" />
      <View style={styles.hint} pointerEvents="box-none">
        <Text variant="footnote" color="callText">
          Drag a box round the part you mean
        </Text>
        <Button title="Cancel" variant="secondary" onPress={cancel} testID="kora-area-cancel" />
      </View>
      {box ? (
        <View style={[styles.box, box]} pointerEvents="none" testID="kora-area-box">
          <View style={styles.tint} />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
  },
  // A dimmer behind the hint, drawn as a layer so its opacity leaves the text alone.
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: t.colors.textPrimary, opacity: 0.25 },
  hint: { marginTop: 64, alignItems: 'center', gap: t.space.sm },
  box: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: t.colors.brandText,
    borderRadius: 8,
    overflow: 'hidden',
  },
  tint: { ...StyleSheet.absoluteFill, backgroundColor: t.colors.brandText, opacity: 0.12 },
}));
