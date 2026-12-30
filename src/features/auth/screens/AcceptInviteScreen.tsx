import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { ApiError } from '@/api';
import { roleLabel } from '@/core/roles';
import { completeSignIn } from '@/lib/auth';
import { Button, Card, Input, PasswordInput, Text } from '@/ui';

import { acceptInvitation, previewInvitation, tokenFromLink, type InvitationPreview } from '../api';
import { AuthScaffold } from './AuthScaffold';

/** Join an organisation from an invitation link (pasted now; opened directly from M03). */
export function AcceptInviteScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>();
  const [link, setLink] = useState(params.token ?? '');
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const token = tokenFromLink(link);

  useEffect(() => {
    if (params.token) void lookUp(params.token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.token]);

  async function lookUp(value = token) {
    setBusy(true);
    setError(null);
    try {
      const invite = await previewInvitation(tokenFromLink(value));
      setPreview(invite);
      setName(invite.full_name);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 410
          ? 'This invitation has expired. Ask for a new one.'
          : e instanceof ApiError
            ? e.message
            : "Couldn't open the invitation.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await completeSignIn(await acceptInvitation(token, password, name));
      router.replace('/start');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't accept the invitation.");
    } finally {
      setBusy(false);
    }
  }

  if (!preview) {
    return (
      <AuthScaffold title="Join your team" subtitle="Paste the invitation link from your email.">
        <Input
          label="Invitation link"
          value={link}
          onChangeText={setLink}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://…"
        />
        {error ? (
          <Text variant="footnote" color="critical">
            {error}
          </Text>
        ) : null}
        <Button title="Continue" onPress={() => lookUp()} loading={busy} disabled={!token} />
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold title={`Join ${preview.organisation_name}`} subtitle={`as ${roleLabel(preview.role)}`}>
      <Card>
        <Text variant="footnote" color="textMuted">
          Invitation for
        </Text>
        <Text variant="body" weight="medium">
          {preview.email}
        </Text>
      </Card>
      {preview.has_account ? null : (
        <Input label="Your name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
      )}
      <PasswordInput
        label={preview.has_account ? 'Your Kora password' : 'Create a password'}
        value={password}
        onChangeText={setPassword}
        autoComplete={preview.has_account ? 'current-password' : 'new-password'}
        textContentType={preview.has_account ? 'password' : 'newPassword'}
      />
      {error ? (
        <Text variant="footnote" color="critical">
          {error}
        </Text>
      ) : null}
      <Button
        title="Join"
        size="lg"
        onPress={accept}
        loading={busy}
        disabled={!password || (!preview.has_account && !name.trim())}
      />
    </AuthScaffold>
  );
}
