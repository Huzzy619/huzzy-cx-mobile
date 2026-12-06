import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { ApiError, api, unwrap } from '@/api';
import { reloadPrincipal } from '@/lib/auth';
import { useSession } from '@/stores/session';
import { Button, Input, Text, toast } from '@/ui';

import { AuthScaffold } from './AuthScaffold';

/** From the verification email: the address and the code it contains. */
export function VerifyEmailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const signedIn = useSession((s) => s.status === 'signedIn' && !s.preview);
  const known = useSession((s) => s.principal?.email);
  const [email, setEmail] = useState(params.email ?? known ?? '');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      unwrap(await api.POST('/api/v1/auth/email/verify', { body: { email: email.trim(), code: code.trim() } }));
      toast({ kind: 'success', message: 'Email verified' });
      if (signedIn) {
        await reloadPrincipal().catch(() => undefined);
        router.replace('/start');
      } else router.replace('/login');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't verify the email.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScaffold title="Verify your email" subtitle="Enter the code from the email we sent you." testID="verify-email">
      <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Input label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode" />
      {error ? (
        <Text variant="footnote" color="critical">
          {error}
        </Text>
      ) : null}
      <Button title="Verify" onPress={submit} loading={busy} disabled={!email.trim() || !code.trim()} />
    </AuthScaffold>
  );
}
