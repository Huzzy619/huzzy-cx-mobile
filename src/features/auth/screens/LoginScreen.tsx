import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import type { TextInputInstance } from 'react-native';

import { ApiError } from '@/api';
import { completeSignIn } from '@/lib/auth';
import { config } from '@/lib/config';
import { useSession } from '@/stores/session';
import { Badge, Button, Input, PasswordInput, Text } from '@/ui';

import { login } from '../api';
import { challengeFrom, useAuthFlow } from '../flow';
import { AuthScaffold } from './AuthScaffold';

/** MOB-SCR-01. Email + password; MFA next if required; organisation choice after. */
export function LoginScreen() {
  const router = useRouter();
  const setChallenge = useAuthFlow((s) => s.setChallenge);
  const revoked = useSession((s) => s.signedOutReason === 'revoked');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);

  async function submit() {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const tokens = await login(email, password);
      const challenge = challengeFrom(tokens);
      if (challenge) {
        setChallenge(challenge);
        router.push('/mfa');
        return;
      }
      await completeSignIn(tokens);
      router.replace('/select-organisation');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't reach Kora. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScaffold
      title="Sign in to Kora"
      subtitle={revoked ? 'You were signed out on this device. Sign in again to continue.' : undefined}
      testID="login-screen"
      footer={
        <>
          <Button
            title="Forgot password?"
            variant="ghost"
            onPress={() => router.push('/forgot-password')}
            testID="forgot-link"
          />
          <Button title="I have an invitation" variant="ghost" onPress={() => router.push('/accept-invite')} />
          {config.appEnv !== 'production' ? (
            <Button
              title="Preview without a server"
              variant="ghost"
              onPress={() => router.push('/preview')}
              testID="preview-link"
            />
          ) : null}
          {config.appEnv !== 'production' ? <Badge label={config.appEnv} tone="degraded" /> : null}
        </>
      }
    >
      <Input
        label="Work email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="username"
        autoComplete="email"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        testID="login-email"
      />
      <PasswordInput
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={setPassword}
        returnKeyType="go"
        onSubmitEditing={submit}
        testID="login-password"
      />
      {error ? (
        <Text variant="footnote" color="critical" accessibilityLiveRegion="polite" testID="login-error">
          {error}
        </Text>
      ) : null}
      <Button title="Sign in" size="lg" onPress={submit} loading={busy} testID="login-submit" />
    </AuthScaffold>
  );
}
