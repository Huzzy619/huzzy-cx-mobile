import { KoraRing } from '@modules/kora-ring';
import * as Device from 'expo-device';
import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { useEffect, useState } from 'react';
import { AppState, Linking, Platform, ScrollView, View } from 'react-native';

import { openNotificationSettings, requestPushPermission, usePushState } from '@/lib/push';
import { makeStyles } from '@/theme';
import { Button, Icon, ListRow, Section, Text } from '@/ui';

import { makerTips, readinessChecks, type Fix, type ReadinessCheck } from '../readiness';

/** Settings → Make sure calls ring (M08, MOB-CMP-29). Rechecks when the agent comes back from Settings. */
export function CallReadinessScreen() {
  const styles = useStyles();
  const checks = useReadinessChecks();
  const tips = Platform.OS === 'android' ? makerTips(Device.manufacturer) : [];
  const allGood = checks.every((check) => check.ok);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={styles.fill} contentContainerStyle={styles.content}>
      <Text variant="body" color="textSecondary" testID="readiness-summary">
        {allGood
          ? 'This phone is ready to ring for calls, even when it’s locked.'
          : 'Fix the items below so calls ring this phone, even when it’s locked.'}
      </Text>

      <Section title="This phone">
        <View style={styles.group}>
          {checks.map((check, index) => (
            <CheckRow key={check.id} check={check} last={index === checks.length - 1} />
          ))}
        </View>
      </Section>

      {tips.length > 0 ? (
        <Section title={`On your ${Device.manufacturer ?? 'phone'}`}>
          <View style={styles.tips}>
            {tips.map((tip) => (
              <Text key={tip} variant="footnote" color="textSecondary">
                {`• ${tip}`}
              </Text>
            ))}
          </View>
        </Section>
      ) : null}
    </ScrollView>
  );
}

function CheckRow({ check, last }: { check: ReadinessCheck; last: boolean }) {
  return (
    <ListRow
      title={check.title}
      subtitle={check.detail}
      leading={<Icon name={check.ok ? 'check' : 'warning'} size={20} color={check.ok ? 'verified' : 'degraded'} />}
      trailing={
        !check.ok && check.fix ? (
          <Button title="Fix" variant="secondary" onPress={() => void runFix(check.fix!)} testID={`fix-${check.id}`} />
        ) : undefined
      }
      separator={!last}
      testID={`check-${check.id}`}
    />
  );
}

async function runFix(fix: Fix) {
  if (fix === 'notifications') {
    if (!(await requestPushPermission())) openNotificationSettings();
  }
  if (fix === 'microphone') {
    const result = await requestRecordingPermissionsAsync();
    if (!result.granted) void Linking.openSettings();
  }
  if (fix === 'fullScreen') KoraRing.openFullScreenIntentSettings();
  if (fix === 'battery') KoraRing.openBatteryOptimizationSettings();
}

/** The facts behind each check, read again whenever the agent comes back from Settings. */
function useReadinessChecks(): ReadinessCheck[] {
  const notifications = usePushState((s) => s.permission?.granted ?? false);
  const [microphone, setMicrophone] = useState(false);
  // Bumped on return to the app, so the native checks below are read again.
  const [, setReturns] = useState(0);

  useEffect(() => {
    const readMicrophone = () =>
      void getRecordingPermissionsAsync().then(
        (result) => setMicrophone(result.granted),
        () => setMicrophone(false),
      );
    readMicrophone();
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active') return;
      readMicrophone();
      setReturns((count) => count + 1);
    });
    return () => subscription.remove();
  }, []);

  return readinessChecks({
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    notifications,
    microphone,
    callKit: KoraRing.callKitAvailable(),
    voipRegistered: KoraRing.voipToken() !== null,
    fullScreen: KoraRing.canUseFullScreenIntent(),
    batteryUnrestricted: KoraRing.isIgnoringBatteryOptimizations(),
  });
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.colors.canvas },
  content: { padding: t.sizes.gutter, gap: t.space.xxl, paddingBottom: t.space.huge },
  group: { borderRadius: t.radius.card, overflow: 'hidden' },
  tips: { gap: t.space.sm },
}));
