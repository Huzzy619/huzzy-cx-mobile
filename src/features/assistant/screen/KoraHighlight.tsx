import type { ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';

import { useKoraHighlight } from './store';

/**
 * Rings what Kora just filled in, or the control it hands to the user (AK21, ASK-ACT-08). Wrap the row or field and
 * give it the same key the screen declared as `target`. It draws nothing extra otherwise.
 */
export function KoraHighlight({ id, children }: { id: string; children: ReactNode }) {
  const on = useKoraHighlight(id);
  const styles = useStyles();
  return <View style={on ? styles.on : styles.off}>{children}</View>;
}

const useStyles = makeStyles((t) => ({
  on: { borderWidth: 2, borderColor: t.colors.brand, borderRadius: t.radius.card },
  // Same box when off, so the row doesn't jump when the ring appears.
  off: { borderWidth: 2, borderColor: 'transparent', borderRadius: t.radius.card },
}));
