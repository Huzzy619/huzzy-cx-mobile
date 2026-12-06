import { useState } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Button, Input, ListRow, Sheet, showActions, Text } from '@/ui';

import { isValid, ROLE_CHOICES, validateInvite, type InviteErrors, type InviteForm } from '../model';

const EMPTY: InviteForm = { email: '', fullName: '', role: 'agent' };

/** Email, name and role (a native picker). Errors show after the first try, then as they type. */
export function InviteSheet({
  visible,
  busy,
  onClose,
  onInvite,
}: {
  visible: boolean;
  busy: boolean;
  onClose: () => void;
  onInvite: (form: InviteForm) => Promise<boolean>;
}) {
  const styles = useStyles();
  const [form, setForm] = useState<InviteForm>(EMPTY);
  const [tried, setTried] = useState(false);
  const errors: InviteErrors = tried ? validateInvite(form) : {};
  const roleError = errors.role;
  const role = ROLE_CHOICES.find((choice) => choice.value === form.role);
  const set = (key: keyof InviteForm) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const pickRole = () =>
    showActions({
      title: 'Role',
      actions: ROLE_CHOICES.map((choice) => ({ label: choice.label, onPress: () => set('role')(choice.value) })),
    });

  const submit = async () => {
    setTried(true);
    if (!isValid(validateInvite(form))) return;
    if (await onInvite({ ...form, email: form.email.trim(), fullName: form.fullName.trim() })) {
      setForm(EMPTY);
      setTried(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Invite to the team" testID="invite-sheet">
      <Input
        label="Email"
        value={form.email}
        onChangeText={set('email')}
        error={errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        testID="invite-email"
      />
      <Input
        label="Name"
        value={form.fullName}
        onChangeText={set('fullName')}
        error={errors.fullName}
        autoComplete="name"
        testID="invite-name"
      />
      <View style={styles.group}>
        <ListRow
          title="Role"
          trailing={<Text variant="body">{role?.label ?? 'Choose'}</Text>}
          chevron
          separator={false}
          onPress={pickRole}
          testID="invite-role"
        />
      </View>
      {roleError ? (
        <Text variant="footnote" color="critical">
          {roleError}
        </Text>
      ) : null}
      <Button title="Send invite" loading={busy} disabled={busy} onPress={submit} testID="invite-send" />
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.sunken },
}));
