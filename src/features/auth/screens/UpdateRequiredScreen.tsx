import { Linking, View } from 'react-native';

import { useSession } from '@/stores/session';
import { makeStyles } from '@/theme';
import { Button, EmptyState } from '@/ui';

/** Forced upgrade (MOB-BE-03, MOB-DEC-42): the API answered 426 for this build. */
export function UpdateRequiredScreen() {
  const styles = useStyles();
  const upgrade = useSession((s) => s.upgrade);
  return (
    <View style={styles.fill} testID="update-required">
      <EmptyState
        icon="info"
        title="Update Kora to continue"
        body={
          upgrade
            ? `This version is no longer supported. Version ${upgrade.min_version} or later is required.`
            : undefined
        }
        action={
          upgrade?.store_url ? (
            <Button title="Update" size="lg" onPress={() => Linking.openURL(upgrade.store_url)} />
          ) : undefined
        }
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.colors.canvas },
}));
