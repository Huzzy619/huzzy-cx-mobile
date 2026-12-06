import { useRouter } from 'expo-router';
import { useState } from 'react';

import { ApiError } from '@/api';
import { Button, Input, Text } from '@/ui';

import { forgotPassword } from '../api';
import { AuthScaffold } from './AuthScaffold';

/** Sends reset instructions. The answer is the same whether or not the account exists. */
export function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const result = await forgotPassword(email);
      setSent(result.detail || "If an account exists for that email, we've sent reset instructions.");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't reach Kora.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <AuthScaffold title="Check your email" subtitle={sent}>
        <Button
          title="I have a reset link or code"
          onPress={() => router.replace({ pathname: '/reset-password', params: { email } })}
        />
        <Button title="Back to sign in" variant="ghost" onPress={() => router.replace('/login')} />
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold title="Reset your password" subtitle="We'll email you a link and a code.">
      <Input
        label="Work email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        onSubmitEditing={submit}
      />
      {error ? (
        <Text variant="footnote" color="critical">
          {error}
        </Text>
      ) : null}
      <Button title="Send instructions" onPress={submit} loading={busy} disabled={!email.trim()} />
    </AuthScaffold>
  );
}
