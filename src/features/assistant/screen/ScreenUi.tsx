/**
 * What the user sees while Kora works a screen (AK21): the "Save these changes?" strip with before and after, and the
 * Undo strip. The highlight on fields Kora filled or hands over is drawn by the screens themselves, through
 * `useKoraHighlight`. Mounted once above the app.
 */
import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles } from '@/theme';
import { Button, FloatingBar, Text } from '@/ui';

import { tapAnswer } from './confirm';
import { operator, useScreenStore } from './store';

const UNDO_VISIBLE_MS = 20_000;

export function ScreenUi() {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  return (
    <View pointerEvents="box-none" style={[styles.layer, { paddingBottom: insets.bottom + 72 }]}>
      <UndoStrip />
      <ConfirmStrip />
    </View>
  );
}

function ConfirmStrip() {
  const confirm = useScreenStore((state) => state.confirm);
  const styles = useStyles();
  if (!confirm) return null;
  return (
    <FloatingBar style={styles.strip} testID="kora-confirm">
      <View style={styles.body} accessibilityRole="alert">
        <Text variant="title">{confirm.rows.length ? 'Save these changes?' : `${confirm.summary}?`}</Text>
        {confirm.rows.map((row) => (
          <Text key={row.label} variant="footnote" color="textMuted" testID="kora-confirm-row">
            {row.label}: {row.before} → {row.after}
          </Text>
        ))}
        <Text variant="footnote" color="textMuted">
          Say yes, or tap Save.
        </Text>
        <View style={styles.buttons}>
          <Button title="Not now" variant="secondary" onPress={() => void tapAnswer(false)} testID="kora-confirm-no" />
          <Button title="Save" variant="brand" confirm onPress={() => void tapAnswer(true)} testID="kora-confirm-yes" />
        </View>
      </View>
    </FloatingBar>
  );
}

function UndoStrip() {
  const offer = useScreenStore((state) => state.offer);
  const styles = useStyles();
  useEffect(() => {
    if (!offer) return;
    const timer = setTimeout(() => useScreenStore.setState({ offer: null }), UNDO_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [offer]);
  if (!offer) return null;
  return (
    <FloatingBar style={styles.strip} testID="kora-undo">
      <View style={styles.undo} accessibilityRole="alert">
        <Text variant="body" style={styles.undoText}>
          {offer.kind === 'fill' ? `Kora filled in ${offer.label}.` : `${offer.label} saved.`}
        </Text>
        <Button
          title={offer.kind === 'fill' ? 'Undo fill' : 'Undo'}
          variant="secondary"
          onPress={() => void operator.undo()}
          testID="kora-undo-button"
        />
      </View>
    </FloatingBar>
  );
}

const useStyles = makeStyles((t) => ({
  layer: { position: 'absolute', left: 0, right: 0, bottom: 0, top: 0, justifyContent: 'flex-end', gap: t.space.sm },
  strip: { marginHorizontal: t.sizes.gutter },
  body: { padding: t.space.lg, gap: t.space.xs },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: t.space.sm, marginTop: t.space.sm },
  undo: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, padding: t.space.md },
  undoText: { flex: 1 },
}));
