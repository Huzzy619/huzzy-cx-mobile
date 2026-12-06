import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { markExplained, requestPushPermission, usePermissionStep } from '@/lib/push';
import { useSession } from '@/stores/session';
import { makeStyles } from '@/theme';
import { Button, Icon, Sheet, Text } from '@/ui';

const SETTLE_MS = 1500;

/**
 * Asks for notification permission after landing, with a reason first (M04 §1): never at launch,
 * never twice. "Not now" leaves the fix-it row in Settings → Notifications.
 */
export function PushPrompt() {
  const styles = useStyles();
  const step = usePermissionStep();
  const preview = useSession((s) => s.preview);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);

  const visible = settled && !preview && step === 'explain';
  return (
    <Sheet visible={visible} onClose={markExplained} title="Stay on top of your work" testID="push-prompt">
      <View style={styles.body}>
        <Icon name="alerts" size={32} color="brand" />
        <Text variant="body">
          Kora tells you when a customer is waiting, an approval needs you or something urgent happens, even when the
          app is closed.
        </Text>
        <Text variant="footnote" color="textMuted">
          Lock-screen notifications say only what kind they are unless you choose to show details.
        </Text>
        <Button title="Turn on notifications" onPress={() => void requestPushPermission()} testID="push-allow" />
        <Button title="Not now" variant="ghost" onPress={markExplained} testID="push-not-now" />
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.lg, padding: t.sizes.gutter, paddingBottom: t.space.xxl },
}));
