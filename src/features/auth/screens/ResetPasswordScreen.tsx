import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { ApiError } from '@/api';
import { Button, Input, PasswordInput, Text, toast } from '@/ui';

import { resetPassword, tokenFromLink } from '../api';
import { AuthScaffold } from './AuthScaffold';

/** From the email: paste the link (or open it once universal links land in M03), or enter the code. */
export function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string; email?: string }>();
  const [link, setLink] = useState(params.token ?? '');
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const useCode = !link.trim();

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await resetPassword(
        useCode ? { email, code, newPassword: password } : { token: tokenFromLink(link), newPassword: password },
      );
      toast({ kind: 'success', message: 'Password changed. Sign in with your new password.' });
      router.replace('/login');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't reset the password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScaffold
      title="Choose a new password"
      subtitle="Paste the link from the email, or use the email address and code."
    >
      <Input
        label="Reset link"
        value={link}
        onChangeText={setLink}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="https://…"
      />
      {useCode ? (
        <>
          <Input
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <Input
            label="Code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
          />
        </>
      ) : null}
      <PasswordInput
        label="New password"
        value={password}
        onChangeText={setPassword}
        autoComplete="new-password"
        textContentType="newPassword"
      />
      {error ? (
        <Text variant="footnote" color="critical">
          {error}
        </Text>
      ) : null}
      <Button title="Set password" onPress={submit} loading={busy} disabled={!password} />
    </AuthScaffold>
  );
}
