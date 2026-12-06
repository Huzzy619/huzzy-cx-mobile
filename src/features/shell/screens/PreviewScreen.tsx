import { ScrollView, View } from 'react-native';

import { roleLabel } from '@/core/roles';
import { signInPreview } from '@/lib/auth';
import { config } from '@/lib/config';
import { makeStyles } from '@/theme';
import { Badge, ListRow, Section, Text } from '@/ui';

const ROLES = ['agent', 'supervisor', 'qa', 'owner', 'admin', 'finance', 'unknown-role'];

/**
 * Dev builds only: preview a persona's shell without a server (no tokens, no API calls).
 * Real sign-in is LoginScreen.
 */
export function PreviewScreen() {
  const styles = useStyles();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={styles.fill} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Text variant="display">Kora</Text>
        <Text variant="body" color="textMuted">
          Preview a role&apos;s app without signing in. Screens that need the API stay empty.
        </Text>
        <Badge label={config.appEnv} tone="degraded" />
      </View>
      <Section title="Preview as">
        <View style={styles.group}>
          {ROLES.map((role, i) => (
            <ListRow
              key={role}
              title={role === 'unknown-role' ? 'Unknown role (persona gate)' : roleLabel(role)}
              chevron
              separator={i < ROLES.length - 1}
              onPress={() => signInPreview(role === 'unknown-role' ? 'janitor' : role)}
              testID={`mock-role-${role}`}
            />
          ))}
        </View>
      </Section>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.colors.canvas },
  content: { padding: t.sizes.gutter, gap: t.space.xxxl },
  hero: { gap: t.space.sm, paddingTop: t.space.huge },
  group: { borderRadius: t.radius.card, overflow: 'hidden' },
}));
