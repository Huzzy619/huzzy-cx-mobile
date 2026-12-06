import { useEffect } from 'react';
import { View } from 'react-native';

import { signOut } from '@/lib/auth';
import { unlock } from '@/lib/auth/app-lock';
import { useSession } from '@/stores/session';
import { makeStyles } from '@/theme';
import { Avatar, Button, Text } from '@/ui';

/** MOB-SCR-04. Prompts on appear; Sign out is the way out if biometrics fail. */
export function LockScreen() {
  const styles = useStyles();
  const principal = useSession((s) => s.principal);

  useEffect(() => {
    void unlock();
  }, []);

  return (
    <View style={styles.fill} testID="lock-screen">
      <View style={styles.center}>
        {principal ? <Avatar name={principal.name} size={72} /> : null}
        <Text variant="title" align="center">
          Kora is locked
        </Text>
        {principal ? (
          <Text variant="body" color="textMuted" align="center">
            {principal.organisationName}
          </Text>
        ) : null}
      </View>
      <View style={styles.actions}>
        <Button title="Unlock" size="lg" onPress={() => unlock()} testID="unlock" />
        <Button title="Sign out" variant="ghost" onPress={() => signOut()} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.colors.canvas, padding: t.space.xxl, justifyContent: 'space-between' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: t.space.md },
  actions: { gap: t.space.sm, paddingBottom: t.space.xxl },
}));
