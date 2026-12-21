import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';

import { ApiError } from '@/api';
import { qk } from '@/api/query-keys';
import { KoraHighlight, useKoraForm } from '@/features/assistant';
import { haptic } from '@/lib/haptics';
import { usePreferences } from '@/stores/preferences';
import { useSession } from '@/stores/session';
import { makeStyles } from '@/theme';
import {
  Badge,
  Button,
  confirmAction,
  ErrorPanel,
  Icon,
  ListRow,
  MaskedValue,
  OtpInput,
  PasswordInput,
  Section,
  SegmentedControl,
  Sheet,
  SkeletonRow,
  Text,
  toast,
} from '@/ui';

import {
  changePassword,
  confirmTotp,
  deviceSubtitle,
  startTotpSetup,
  useDevices,
  useMfaStatus,
  useRevokeDevice,
  type Device,
} from '../api';

const LOCK_OPTIONS: { value: string; label: string }[] = [
  { value: '0', label: 'Always' },
  { value: '5', label: '5 min' },
  { value: '30', label: '30 min' },
  { value: 'off', label: 'Off' },
];

/** MOB-SCR-44: app lock, password, sign-in methods and devices. */
export function SecurityScreen() {
  const styles = useStyles();
  const preview = useSession((s) => s.preview);
  const lockAfter = usePreferences((s) => s.lockAfterMinutes);
  const setPref = usePreferences((s) => s.set);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [totpOpen, setTotpOpen] = useState(false);

  // Passwords are never Ask Kora's to type or save: it only shows where to go (AK21, tier never).
  useKoraForm(
    preview
      ? null
      : {
          id: 'password',
          label: 'Change password',
          about: 'Your current and new password.',
          tier: 'never',
          target: 'password',
          fields: [
            { name: 'currentPassword', label: 'Current password', type: 'text' },
            { name: 'newPassword', label: 'New password', type: 'text' },
          ],
          values: {},
          saved: {},
          setValues: () => undefined,
          submit: async () => ({ ok: false, error: 'Passwords are changed by the user.' }),
        },
  );

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={styles.fill} contentContainerStyle={styles.content}>
      <Section title="App lock">
        <SegmentedControl
          segments={LOCK_OPTIONS}
          value={lockAfter === null ? 'off' : String(lockAfter)}
          onChange={(v) => setPref('lockAfterMinutes', v === 'off' ? null : Number(v))}
        />
        <Text variant="footnote" color="textMuted">
          Ask for Face ID, fingerprint or your passcode when you come back to Kora.
        </Text>
      </Section>

      {preview ? (
        <Text variant="body" color="textMuted">
          Sign in to manage your password, sign-in methods and devices.
        </Text>
      ) : (
        <>
          <Section title="Password">
            <View style={styles.group}>
              <KoraHighlight id="password">
                <ListRow
                  title="Change password"
                  chevron
                  separator={false}
                  onPress={() => setPasswordOpen(true)}
                  testID="change-password"
                />
              </KoraHighlight>
            </View>
          </Section>
          <MfaSection onAddTotp={() => setTotpOpen(true)} />
          <DevicesSection />
        </>
      )}

      <PasswordSheet visible={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <TotpSheet visible={totpOpen} onClose={() => setTotpOpen(false)} />
    </ScrollView>
  );
}

function MfaSection({ onAddTotp }: { onAddTotp: () => void }) {
  const styles = useStyles();
  const status = useMfaStatus();
  const factors = status.data?.factors ?? [];
  const hasTotp = factors.some((f) => f.kind === 'totp');
  return (
    <Section title="Sign-in methods">
      <View style={styles.group}>
        {status.isPending ? <SkeletonRow /> : null}
        {status.error ? <ErrorPanel error={status.error} onRetry={() => status.refetch()} /> : null}
        {factors.map((factor) => (
          <ListRow
            key={factor.id}
            title={factor.label || factor.kind}
            subtitle={
              factor.kind === 'totp'
                ? 'Authenticator app'
                : factor.kind === 'passkey'
                  ? 'Passkey'
                  : factor.kind.toUpperCase()
            }
            trailing={factor.is_default ? <Badge label="Default" tone="info" /> : undefined}
          />
        ))}
        {!status.isPending && !hasTotp ? (
          <ListRow
            title="Add authenticator app"
            leading={<Icon name="lock" color="brandText" />}
            onPress={onAddTotp}
            separator={false}
            testID="add-totp"
          />
        ) : null}
      </View>
      <Text variant="footnote" color="textMuted">
        Passkeys and SMS are managed on the web for now.
      </Text>
    </Section>
  );
}

function DevicesSection() {
  const styles = useStyles();
  const devices = useDevices();
  const revoke = useRevokeDevice();

  function ask(device: Device) {
    confirmAction({
      title: `Sign out ${device.name || 'this device'}?`,
      message: 'It will need to sign in again. Anything open there stops updating.',
      confirmLabel: 'Sign out device',
      onConfirm: () =>
        revoke.mutate(device.id, {
          onSuccess: () => {
            haptic.confirm();
            toast({ kind: 'success', message: 'Device signed out' });
          },
          onError: (e) =>
            toast({ kind: 'error', message: e instanceof ApiError ? e.message : "Couldn't sign it out." }),
        }),
    });
  }

  return (
    <Section title="Devices">
      <View style={styles.group}>
        {devices.isPending ? [0, 1].map((i) => <SkeletonRow key={i} />) : null}
        {devices.error ? <ErrorPanel error={devices.error} onRetry={() => devices.refetch()} /> : null}
        {devices.data?.map((device, i, all) => (
          <ListRow
            key={device.id}
            title={device.name || (device.kind === 'mobile' ? 'Phone' : 'Browser')}
            subtitle={deviceSubtitle(device)}
            leading={<Icon name={device.kind === 'mobile' ? 'voice' : 'desk'} color="textSecondary" />}
            trailing={device.current ? <Badge label="This device" tone="verified" /> : undefined}
            onPress={device.current ? undefined : () => ask(device)}
            separator={i < all.length - 1}
            testID={`device-${device.platform}`}
          />
        ))}
      </View>
    </Section>
  );
}

function PasswordSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const client = useQueryClient();
  const userId = useSession((s) => s.principal?.userId ?? '');

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await changePassword(current, next);
      await client.invalidateQueries({ queryKey: qk.devices(userId) });
      toast({ kind: 'success', message: 'Password changed. Other devices were signed out.' });
      setCurrent('');
      setNext('');
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't change the password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Change password">
      <PasswordInput label="Current password" value={current} onChangeText={setCurrent} />
      <PasswordInput
        label="New password"
        value={next}
        onChangeText={setNext}
        autoComplete="new-password"
        textContentType="newPassword"
        hint="At least 12 characters."
      />
      {error ? (
        <Text variant="footnote" color="critical">
          {error}
        </Text>
      ) : null}
      <Button title="Change password" onPress={submit} loading={busy} disabled={!current || !next} />
      <Text variant="footnote" color="textMuted">
        Every other device will be signed out.
      </Text>
    </Sheet>
  );
}

/** On the phone itself a QR code is useless: open the authenticator directly, or copy the key. */
function TotpSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [setup, setSetup] = useState<{ uri: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const client = useQueryClient();
  const userId = useSession((s) => s.principal?.userId ?? '');

  async function begin() {
    setError(null);
    try {
      const result = await startTotpSetup();
      setSetup({ uri: result.otpauth_uri, secret: result.secret });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't start setup.");
    }
  }

  async function confirm(value: string) {
    try {
      await confirmTotp(value);
      haptic.confirm();
      await client.invalidateQueries({ queryKey: qk.mfa(userId) });
      toast({ kind: 'success', message: 'Authenticator app added' });
      setSetup(null);
      setCode('');
      onClose();
    } catch (e) {
      setCode('');
      setError(e instanceof ApiError ? e.message : "That code didn't work.");
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Add authenticator app">
      {!setup ? (
        <>
          <Text variant="body">Use an app like 1Password, Google Authenticator or Microsoft Authenticator.</Text>
          <Button title="Continue" onPress={begin} testID="totp-begin" />
        </>
      ) : (
        <>
          <Button title="Open authenticator app" onPress={() => Linking.openURL(setup.uri)} />
          <Text variant="footnote" color="textMuted">
            Or enter this key manually:
          </Text>
          <MaskedValue masked="•••• •••• •••• ••••" onReveal={async () => setup.secret} />
          <Text variant="body">Then enter the 6-digit code it shows.</Text>
          <OtpInput value={code} onChange={setCode} onComplete={confirm} error={Boolean(error)} autoFocus={false} />
        </>
      )}
      {error ? (
        <Text variant="footnote" color="critical">
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.colors.canvas },
  content: { padding: t.sizes.gutter, gap: t.space.xxl, paddingBottom: t.space.huge },
  group: { borderRadius: t.radius.card, overflow: 'hidden' },
}));
