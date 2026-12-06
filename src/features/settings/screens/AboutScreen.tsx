import { getRecordingPermissionsAsync } from 'expo-audio';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useState } from 'react';
import { Platform, ScrollView, Share, View } from 'react-native';

import { config } from '@/lib/config';
import { diagnosticsReport, recentDiagnostics, type DiagnosticsInfo } from '@/lib/diagnostics';
import { useRealtimeState } from '@/lib/realtime';
import { makeStyles } from '@/theme';
import { Button, ListRow, Section, Text, toast } from '@/ui';

const permissionWord = (status: { granted: boolean; canAskAgain?: boolean }) =>
  status.granted ? 'allowed' : status.canAskAgain === false ? 'blocked' : 'not asked yet';

function staticInfo(): Omit<DiagnosticsInfo, 'connection' | 'permissions'> {
  return {
    appVersion: Application.nativeApplicationVersion ?? 'dev',
    build: Application.nativeBuildVersion ?? 'dev',
    environment: config.appEnv,
    runtime: `Expo ${Constants.expoConfig?.sdkVersion ?? '?'} · RN ${Platform.constants?.reactNativeVersion ? Object.values(Platform.constants.reactNativeVersion).slice(0, 3).join('.') : '?'}`,
    os: `${Platform.OS} ${Device.osVersion ?? Platform.Version}`,
    device: Device.modelName ?? 'unknown',
    apiHost: config.apiBaseUrl.replace(/^https?:\/\//, ''),
  };
}

/** Settings → About (M11): versions, and "Export diagnostics" for support (MOB-QA-43). */
export function AboutScreen() {
  const styles = useStyles();
  const connection = useRealtimeState((s) => s.state);
  const [busy, setBusy] = useState(false);
  const info = staticInfo();

  const exportDiagnostics = async () => {
    setBusy(true);
    try {
      const [push, microphone] = await Promise.all([
        Notifications.getPermissionsAsync(),
        getRecordingPermissionsAsync(),
      ]);
      const report = diagnosticsReport(
        {
          ...info,
          connection,
          permissions: { notifications: permissionWord(push), microphone: permissionWord(microphone) },
        },
        recentDiagnostics(),
      );
      await Share.share({ message: report, title: 'Kora diagnostics' });
    } catch {
      toast({ kind: 'error', message: "Couldn't build the report. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={styles.fill} contentContainerStyle={styles.content}>
      <Section title="This app">
        <View style={styles.group}>
          <ListRow title="Version" trailing={<Text variant="body">{`${info.appVersion} (${info.build})`}</Text>} />
          <ListRow title="Environment" trailing={<Text variant="body">{info.environment}</Text>} />
          <ListRow title="Device" trailing={<Text variant="body">{info.device}</Text>} separator={false} />
        </View>
      </Section>
      <Section title="Support">
        <Text variant="footnote" color="textMuted">
          The report has versions, permission states and recent connection events. It never includes customer details,
          messages or your password. You choose where to send it.
        </Text>
        <Button
          title="Export diagnostics"
          variant="secondary"
          loading={busy}
          onPress={exportDiagnostics}
          testID="about-diagnostics"
        />
      </Section>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.colors.canvas },
  content: { padding: t.sizes.gutter, gap: t.space.xxl, paddingBottom: t.space.huge },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
}));
