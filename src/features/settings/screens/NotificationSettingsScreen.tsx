import { KoraWidgets } from '@modules/kora-widgets';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, Switch, View } from 'react-native';

import {
  openNotificationSettings,
  requestPushPermission,
  sendTestPush,
  usePushState,
  type PermissionState,
} from '@/lib/push';
import { haptic } from '@/lib/haptics';
import { useSession } from '@/stores/session';
import { makeStyles, useTheme } from '@/theme';
import { Button, ErrorPanel, ListRow, Section, SegmentedControl, SkeletonRow, Text, toast } from '@/ui';

import {
  QUIET_PRESETS,
  quietValue,
  useNotificationPrefs,
  useSaveNotificationPrefs,
  withQuiet,
  type NotificationPrefs,
} from '../api';

/** MOB-SCR-43: this phone's permission, channels, lock-screen text, quiet hours, test push. */
export function NotificationSettingsScreen() {
  const styles = useStyles();
  const prefs = useNotificationPrefs();
  const save = useSaveNotificationPrefs();
  const permission = usePushState((s) => s.permission);
  const preview = useSession((s) => s.preview);

  const update = (next: NotificationPrefs) => {
    haptic.selection();
    save.mutate(next, { onError: () => toast({ kind: 'error', message: "Couldn't save. Try again." }) });
  };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={styles.fill} contentContainerStyle={styles.content}>
      <PermissionSection permission={permission} disabled={preview} />

      {prefs.isPending ? (
        <View style={styles.group}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      ) : prefs.error ? (
        <ErrorPanel error={prefs.error} onRetry={() => void prefs.refetch()} />
      ) : prefs.data ? (
        <PreferenceSections prefs={prefs.data} onChange={update} />
      ) : null}
    </ScrollView>
  );
}

function PermissionSection({ permission, disabled }: { permission: PermissionState | null; disabled: boolean }) {
  const styles = useStyles();
  const registered = usePushState((s) => s.registered);
  const [sending, setSending] = useState(false);

  const fix = permission && !permission.granted;
  return (
    <Section title="This phone">
      <View style={styles.group}>
        {fix ? (
          <ListRow
            title="Notifications are off"
            subtitle={
              permission.canAskAgain ? 'Turn them on to get offers and alerts.' : 'Turn them on in Settings for Kora.'
            }
            trailing={
              <Button
                title={permission.canAskAgain ? 'Turn on' : 'Open Settings'}
                variant="secondary"
                onPress={() => (permission.canAskAgain ? void requestPushPermission() : openNotificationSettings())}
                testID="push-fix"
              />
            }
            separator
            testID="push-permission-off"
          />
        ) : (
          <ListRow
            title="Notifications"
            subtitle={registered ? 'On · this phone is registered' : 'On · registering…'}
            chevron
            onPress={openNotificationSettings}
            accessibilityHint="Opens system notification settings"
            testID="push-permission-on"
          />
        )}
        <ListRow
          title="Make sure calls ring"
          subtitle="Check this phone rings for calls, even when locked"
          chevron
          onPress={() => router.push('/settings/calls')}
          testID="calls-readiness"
        />
        <ListRow
          title="Send test notification"
          subtitle="Only this phone receives it"
          separator={false}
          onPress={
            disabled || sending || fix
              ? undefined
              : async () => {
                  setSending(true);
                  const result = await sendTestPush();
                  setSending(false);
                  toast(
                    result.ok
                      ? { kind: 'success', message: 'Test sent. It should arrive in a few seconds.' }
                      : { kind: 'error', message: result.message ?? 'The test could not be sent.' },
                  );
                }
          }
          testID="push-test"
        />
      </View>
    </Section>
  );
}

function PreferenceSections({
  prefs,
  onChange,
}: {
  prefs: NotificationPrefs;
  onChange: (p: NotificationPrefs) => void;
}) {
  const styles = useStyles();
  const theme = useTheme();
  // Supervisors on iPhone (M12): a breaching queue as a Live Activity.
  const canWatchFloor = useSession((s) => Boolean(s.principal?.permissions.includes('floor:read')));
  const showQueueActivity = Platform.OS === 'ios' && canWatchFloor;
  const activitiesOff = showQueueActivity && KoraWidgets.available && !KoraWidgets.activitiesEnabled();
  const toggle = (value: boolean, set: (v: boolean) => void, testID: string) => (
    <Switch
      value={value}
      onValueChange={set}
      trackColor={{ true: theme.colors.verified, false: theme.colors.border }}
      testID={testID}
    />
  );
  const quiet = quietValue(prefs);
  const segments = QUIET_PRESETS.some((p) => p.value === quiet)
    ? [...QUIET_PRESETS]
    : [...QUIET_PRESETS, { value: quiet, label: quiet.replace('-', '–') }];

  return (
    <>
      <Section title="Channels">
        <View style={styles.group}>
          <ListRow
            title="Push"
            subtitle={prefs.push_devices ? undefined : 'No phone registered yet'}
            trailing={toggle(!prefs.push_opt_out, (on) => onChange({ ...prefs, push_opt_out: !on }), 'pref-push')}
          />
          <ListRow
            title="Email"
            trailing={toggle(!prefs.email_opt_out, (on) => onChange({ ...prefs, email_opt_out: !on }), 'pref-email')}
          />
          <ListRow
            title="SMS"
            separator={false}
            trailing={toggle(!prefs.sms_opt_out, (on) => onChange({ ...prefs, sms_opt_out: !on }), 'pref-sms')}
          />
        </View>
        <Text variant="footnote" color="textMuted" style={styles.note}>
          Urgent alerts and security messages still reach you.
        </Text>
      </Section>

      <Section title="Lock screen">
        <View style={styles.group}>
          <ListRow
            title="Show details on lock screen"
            subtitle={
              prefs.lock_screen_details ? 'Names and amounts are visible' : 'Notifications say only what kind they are'
            }
            separator={false}
            trailing={toggle(
              prefs.lock_screen_details,
              (on) => onChange({ ...prefs, lock_screen_details: on }),
              'pref-lock-details',
            )}
          />
        </View>
        {showQueueActivity ? (
          <>
            <View style={styles.group}>
              <ListRow
                title="Queue past target on lock screen"
                subtitle="Waiting and in-target figures stay live until the queue recovers"
                separator={false}
                trailing={toggle(
                  prefs.queue_live_activity,
                  (on) => onChange({ ...prefs, queue_live_activity: on }),
                  'pref-queue-activity',
                )}
              />
            </View>
            <Text variant="footnote" color="textMuted" style={styles.note}>
              {activitiesOff
                ? 'Live Activities are off for Kora. Turn them on in Settings → Kora.'
                : 'A Live Activity on iPhone. It ends by itself after 8 hours.'}
            </Text>
          </>
        ) : null}
      </Section>

      <Section title="Quiet hours">
        <SegmentedControl segments={segments} value={quiet} onChange={(v) => onChange(withQuiet(prefs, v))} />
        <Text variant="footnote" color="textMuted" style={styles.note}>
          No email, SMS or push in these hours, except urgent alerts.
        </Text>
      </Section>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.colors.canvas },
  content: { padding: t.sizes.gutter, gap: t.space.xxl, paddingBottom: t.space.huge },
  group: { borderRadius: t.radius.card, overflow: 'hidden' },
  note: { marginTop: t.space.sm, marginHorizontal: t.space.xs },
}));
