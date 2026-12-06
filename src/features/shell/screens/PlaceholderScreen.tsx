import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { EmptyState, type IconName } from '@/ui';

/** A route that exists in the map but whose feature arrives in a later sprint. */
export function PlaceholderScreen({ title, sprint, icon }: { title: string; sprint: string; icon?: IconName }) {
  const styles = useStyles();
  return (
    <View style={styles.fill} testID={`placeholder-${title.toLowerCase().replace(/\s+/g, '-')}`}>
      <EmptyState icon={icon} title={title} body={`Arrives in ${sprint}.`} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.colors.canvas },
}));
