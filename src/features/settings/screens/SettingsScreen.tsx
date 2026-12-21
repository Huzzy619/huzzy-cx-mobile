import { useRouter, type Href } from 'expo-router';
import { ScrollView, Switch, View } from 'react-native';

import { roleLabel } from '@/core/roles';
import { signOut } from '@/lib/auth';
import { config } from '@/lib/config';
import { isRightToLeft, setRightToLeft, usePseudoLocale } from '@/lib/pseudo-locale';
import { usePreferences, type ThemeMode } from '@/stores/preferences';
import { usePersona, useSession } from '@/stores/session';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, Button, confirmAction, ListRow, Section, SegmentedControl, Text } from '@/ui';

const THEMES: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** Account entry (MOB-IA-01): profile, workspace links, appearance, feedback, data, developer tools, sign out. */
export function SettingsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const router = useRouter();
  const principal = useSession((s) => s.principal);
  const prefs = usePreferences();
  const persona = usePersona();
  const can = (permission: string) => Boolean(principal?.permissions?.includes(permission));
  // What this person can open beyond their tabs (M11). The API still checks every request.
  const workspace = [
    { title: 'Reports', path: '/reports', show: can('analytics:read') && persona !== 'agent' },
    { title: 'Quality reviews', path: '/quality', show: persona !== 'finance' },
    { title: 'Voice agents', path: '/agents', show: can('voice_agents:read') },
    { title: 'Campaigns', path: '/campaigns', show: can('campaigns:read') },
    { title: 'Team', path: '/settings/team', show: can('workforce:manage') },
    { title: 'Billing', path: '/settings/billing', show: can('billing:read') && persona !== 'finance' },
  ] as const;
  const shown = workspace.filter((item) => item.show);

  const pseudo = usePseudoLocale();
  const toggle = (value: boolean, onChange: (v: boolean) => void, testID: string) => (
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ true: theme.colors.verified, false: theme.colors.border }}
      testID={testID}
    />
  );

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={styles.fill} contentContainerStyle={styles.content}>
      {principal ? (
        <View style={styles.profile}>
          <Avatar name={principal.name} size={56} />
          <View style={styles.profileText}>
            <Text variant="title">{principal.name}</Text>
            <Text variant="footnote" color="textMuted">
              {`${roleLabel(principal.role)} · ${principal.organisationName}`}
            </Text>
          </View>
        </View>
      ) : null}

      <Section title="Account">
        <View style={styles.group}>
          <ListRow
            title="Security"
            subtitle="App lock, password, devices"
            chevron
            onPress={() => router.push('/settings/security')}
            testID="settings-security"
          />
          <ListRow
            title="Notifications"
            subtitle="Push, email, quiet hours"
            chevron
            onPress={() => router.push('/settings/notifications')}
            testID="settings-notifications"
          />
          <ListRow
            title="Ask Kora memory"
            subtitle="What Kora remembers about you"
            chevron
            onPress={() => router.push('/settings/ask-kora' as Href)}
            testID="settings-ask-kora"
          />
          <ListRow
            title="Ask Kora voice"
            subtitle="Voice, captions and the welcome"
            chevron
            onPress={() => router.push('/settings/ask-kora-voice' as Href)}
            testID="settings-ask-kora-voice"
          />
          <ListRow
            title="Switch organisation"
            chevron
            separator={false}
            onPress={() => router.push('/switch-organisation')}
            testID="settings-switch-org"
          />
        </View>
      </Section>

      {shown.length ? (
        <Section title="Workspace">
          <View style={styles.group}>
            {shown.map((item, index) => (
              <ListRow
                key={item.path}
                title={item.title}
                chevron
                separator={index < shown.length - 1}
                onPress={() => router.push(item.path)}
                testID={`settings-${item.path.split('/').pop()}`}
              />
            ))}
          </View>
        </Section>
      ) : null}

      <Section title="Appearance">
        <SegmentedControl segments={THEMES} value={prefs.themeMode} onChange={(v) => prefs.set('themeMode', v)} />
      </Section>

      <Section title="Feedback">
        <View style={styles.group}>
          <ListRow title="Sounds" trailing={toggle(prefs.sounds, (v) => prefs.set('sounds', v), 'pref-sounds')} />
          <ListRow
            title="Haptics"
            trailing={toggle(prefs.haptics, (v) => prefs.set('haptics', v), 'pref-haptics')}
            separator={false}
          />
        </View>
      </Section>

      <Section title="Data">
        <View style={styles.group}>
          <ListRow
            title="Data saver"
            subtitle="Refresh less often and use less data on calls"
            trailing={toggle(prefs.dataSaver, (v) => prefs.set('dataSaver', v), 'pref-data-saver')}
          />
          <ListRow
            title="About and diagnostics"
            chevron
            separator={false}
            onPress={() => router.push('/settings/about')}
            testID="settings-about"
          />
        </View>
      </Section>

      {config.appEnv !== 'production' ? (
        <Section title="Developer">
          <View style={styles.group}>
            <ListRow
              title="Component gallery"
              chevron
              onPress={() => router.push('/dev/gallery')}
              testID="dev-gallery"
            />
            <ListRow
              title="API contract check"
              chevron
              onPress={() => router.push('/dev/contract')}
              testID="dev-contract"
            />
            <ListRow
              title="Pseudo-locale"
              subtitle="Accents and 40% longer text, to find clipped labels"
              trailing={toggle(pseudo.on, pseudo.set, 'dev-pseudo-locale')}
            />
            <ListRow
              title="Right-to-left layout"
              subtitle="Mirrors the app as for Arabic. Reloads the app."
              trailing={toggle(isRightToLeft(), setRightToLeft, 'dev-rtl')}
            />
            <ListRow
              title="Preview another role"
              subtitle="Signs out, then opens the role picker"
              chevron
              separator={false}
              onPress={() => signOut()}
              testID="dev-switch-role"
            />
          </View>
        </Section>
      ) : null}

      <Button
        title="Sign out"
        variant="secondary"
        onPress={() =>
          confirmAction({
            title: 'Sign out of Kora?',
            message: 'This phone stops receiving offers and alerts.',
            confirmLabel: 'Sign out',
            onConfirm: () => void signOut(),
          })
        }
        testID="sign-out"
      />
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.colors.canvas },
  content: { padding: t.sizes.gutter, gap: t.space.xxl, paddingBottom: t.space.huge },
  profile: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg },
  profileText: { flex: 1, gap: t.space.xxs },
  group: { borderRadius: t.radius.card, overflow: 'hidden' },
}));
