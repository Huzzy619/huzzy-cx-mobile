import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Button, FloatingBar } from '@/ui';

/** The decision bar (MOB-SCR-22): floating glass on iOS 26; Reject critical, Approve coral. */
export function DecisionBar({
  busy,
  onApprove,
  onReject,
}: {
  busy: 'approve' | 'reject' | null;
  onApprove: () => void;
  onReject: () => void;
}) {
  const styles = useStyles();
  return (
    <FloatingBar style={styles.bar} testID="decision-bar">
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            title="Reject"
            variant="critical"
            onPress={onReject}
            disabled={busy !== null}
            loading={busy === 'reject'}
            testID="approval-reject"
          />
        </View>
        <View style={styles.flex}>
          <Button
            title="Approve"
            variant="brand"
            onPress={onApprove}
            disabled={busy !== null}
            loading={busy === 'approve'}
            testID="approval-approve"
          />
        </View>
      </View>
    </FloatingBar>
  );
}

const useStyles = makeStyles((t) => ({
  bar: { position: 'absolute', left: t.sizes.gutter, right: t.sizes.gutter, bottom: t.space.xl },
  row: { flexDirection: 'row', gap: t.space.sm, padding: t.space.sm },
  flex: { flex: 1 },
}));
