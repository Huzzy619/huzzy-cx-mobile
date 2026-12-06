import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ApiError } from '@/api';
import { completeSignIn } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Button, OtpInput, SegmentedControl, Text } from '@/ui';

import { sendMfaCode, verifyMfa } from '../api';
import { methodLabel, useAuthFlow, usableMethods } from '../flow';
import { AuthScaffold } from './AuthScaffold';

/** MOB-SCR-02. Authenticator, email or SMS code; one-time-code autofill; resend with cooldown. */
export function MfaScreen() {
  const styles = useStyles();
  const router = useRouter();
  const challenge = useAuthFlow((s) => s.challenge);
  const methods = challenge ? usableMethods(challenge) : [];
  const [method, setMethod] = useState(() =>
    challenge?.defaultMethod && methods.includes(challenge.defaultMethod)
      ? challenge.defaultMethod
      : (methods[0] ?? ''),
  );
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (!challenge) return <Redirect href="/login" />;
  const tempToken = challenge.tempToken;

  async function send(target: string) {
    setError(null);
    try {
      const sent = await sendMfaCode(tempToken, target);
      setSentTo(sent.destination);
      setCooldown(sent.resend_in);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't send a code.");
    }
  }

  async function verify(value: string) {
    setBusy(true);
    setError(null);
    try {
      const tokens = await verifyMfa(tempToken, method, value);
      haptic.confirm();
      useAuthFlow.getState().setChallenge(null);
      await completeSignIn(tokens);
      router.replace('/select-organisation');
    } catch (e) {
      haptic.error();
      setCode('');
      setError(e instanceof ApiError ? e.message : "Couldn't verify the code.");
    } finally {
      setBusy(false);
    }
  }

  if (methods.length === 0) {
    return (
      <AuthScaffold
        title="Verify it's you"
        subtitle="Your account only has a passkey. Sign in on the web for now; passkeys on the phone are coming."
      >
        <Button title="Back to sign in" variant="secondary" onPress={() => router.replace('/login')} />
      </AuthScaffold>
    );
  }

  const isCodeSend = method === 'email' || method === 'sms';
  return (
    <AuthScaffold
      title="Verify it's you"
      subtitle={
        method === 'totp'
          ? 'Enter the 6-digit code from your authenticator app.'
          : sentTo
            ? `We sent a code to ${sentTo}.`
            : methodLabel(method, challenge)
      }
      testID="mfa-screen"
    >
      {methods.length > 1 ? (
        <SegmentedControl
          segments={methods.map((m) => ({ value: m, label: m === 'totp' ? 'App' : m === 'sms' ? 'SMS' : 'Email' }))}
          value={method}
          onChange={(m) => {
            setMethod(m);
            setCode('');
            setSentTo(null);
            setError(null);
          }}
        />
      ) : null}
      {isCodeSend && !sentTo ? (
        <Button
          title={`Send code — ${methodLabel(method, challenge)}`}
          variant="secondary"
          onPress={() => send(method)}
          testID="mfa-send"
        />
      ) : (
        <View style={styles.code}>
          <OtpInput value={code} onChange={setCode} onComplete={verify} error={Boolean(error)} />
          {isCodeSend ? (
            <Button
              title={cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
              variant="ghost"
              disabled={cooldown > 0}
              onPress={() => send(method)}
            />
          ) : null}
        </View>
      )}
      {error ? (
        <Text variant="footnote" color="critical" align="center" accessibilityLiveRegion="polite" testID="mfa-error">
          {error}
        </Text>
      ) : null}
      {busy ? (
        <Text variant="footnote" color="textMuted" align="center">
          Verifying…
        </Text>
      ) : null}
    </AuthScaffold>
  );
}

const useStyles = makeStyles((t) => ({
  code: { gap: t.space.md, alignItems: 'center' },
}));
