import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { t } from '@/i18n';
import { signOut } from '@/lib/auth';
import { makeStyles } from '@/theme';
import { Button, EmptyState } from '@/ui';

/** MOB-IA-06: an unknown or missing role never gets a workspace. */
export function PersonaGateScreen() {
  const styles = useStyles();
  const router = useRouter();
  return (
    <View style={styles.fill} testID="persona-gate">
      <EmptyState
        icon="lock"
        title={t('persona.gateTitle')}
        body={t('persona.gateBody')}
        action={
          <View style={styles.actions}>
            <Button
              title="Switch organisation"
              onPress={() => router.push('/switch-organisation')}
              testID="gate-switch-org"
            />
            <Button title="Sign out" variant="secondary" onPress={() => signOut()} testID="gate-sign-out" />
          </View>
        }
      />
    </View>
  );
}

const useStyles = makeStyles((th) => ({
  fill: { flex: 1, backgroundColor: th.colors.canvas },
  actions: { gap: th.space.sm, alignSelf: 'stretch' },
}));
