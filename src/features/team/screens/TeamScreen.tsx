import { useMemo, useState } from 'react';
import { Share, View } from 'react-native';

import { ApiError } from '@/api/errors';
import { config } from '@/lib/config';
import { useSession } from '@/stores/session';
import { makeStyles } from '@/theme';
import { Avatar, Button, confirmAction, ListRow, Screen, showActions, toast, type Action } from '@/ui';

import { useTeam, useTeamActions, type Member } from '../api';
import { InviteSheet } from '../components/InviteSheet';
import { canSuspend, inviteLink, inviteMessage, memberLine, sortMembers, type InviteForm } from '../model';
import { usePageContext } from '@/features/assistant';

const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : 'Try again in a moment.');

/**
 * Team (M11): who's here, their role and whether they're ready at the desk. Invite, re-send or
 * share an invite link (share sheet, only when asked), and suspend with a confirmation.
 */
export function TeamScreen() {
  const styles = useStyles();
  const team = useTeam();
  usePageContext('team');
  const { invite, resend, suspend } = useTeamActions();
  const principal = useSession((s) => s.principal);
  const [inviting, setInviting] = useState(false);
  const members = useMemo(() => (team.data ? sortMembers(team.data) : undefined), [team.data]);

  const share = async (member: Member, token: string | null | undefined) => {
    if (!token) return;
    const link = inviteLink(token, config.webBaseUrl);
    await Share.share({ message: inviteMessage(principal?.organisationName ?? 'your team', link) });
  };

  const sendInvite = async (form: InviteForm): Promise<boolean> => {
    try {
      const member = await invite.mutateAsync({ email: form.email, full_name: form.fullName, role: form.role });
      setInviting(false);
      toast({
        kind: 'success',
        message: `Invite sent to ${member.email}`,
        action: member.invitation_token
          ? { label: 'Share link', onPress: () => void share(member, member.invitation_token) }
          : undefined,
      });
      return true;
    } catch (error) {
      toast({ kind: 'error', message: messageOf(error) });
      return false;
    }
  };

  const resendInvite = async (member: Member, thenShare: boolean) => {
    try {
      const fresh = await resend.mutateAsync(member.id);
      if (thenShare) await share(fresh, fresh.invitation_token);
      else toast({ kind: 'success', message: `New invite sent to ${member.email}` });
    } catch (error) {
      toast({ kind: 'error', message: messageOf(error) });
    }
  };

  const confirmSuspend = (member: Member) =>
    confirmAction({
      title: `Suspend ${member.full_name || member.email}?`,
      message: 'They are signed out everywhere and can’t sign in until an admin restores them on the web.',
      confirmLabel: 'Suspend',
      destructive: true,
      onConfirm: async () => {
        try {
          await suspend.mutateAsync(member.id);
          toast({ kind: 'success', message: `${member.full_name || member.email} is suspended` });
        } catch (error) {
          toast({ kind: 'error', message: messageOf(error) });
        }
      },
    });

  const openMember = (member: Member) => {
    const actions: Action[] = [];
    if (member.status === 'invited') {
      actions.push({ label: 'Re-send invite', onPress: () => void resendInvite(member, false) });
      // A fresh link: the old one stops working, so nobody holds two.
      actions.push({ label: 'Share invite link', onPress: () => void resendInvite(member, true) });
    }
    if (canSuspend(member, principal?.email)) {
      actions.push({ label: 'Suspend', destructive: true, onPress: () => confirmSuspend(member) });
    }
    if (actions.length) showActions({ title: member.full_name || member.email, actions });
  };

  return (
    <Screen
      query={{ ...team, data: members }}
      isEmpty={(rows) => rows.length === 0}
      empty={{ title: 'No one here yet', body: 'Invite your team to start taking conversations.' }}
    >
      {(rows) => (
        <View style={styles.content}>
          <Button title="Invite someone" onPress={() => setInviting(true)} testID="team-invite" />
          <View style={styles.group} testID="team-list">
            {rows.map((member, index) => (
              <ListRow
                key={member.id}
                title={member.full_name || member.email}
                subtitle={memberLine(member)}
                leading={<Avatar name={member.full_name || member.email} size={36} />}
                onPress={() => openMember(member)}
                onLongPress={() => openMember(member)}
                separator={index < rows.length - 1}
                testID={`member-${member.id}`}
              />
            ))}
          </View>
          <InviteSheet
            visible={inviting}
            busy={invite.isPending}
            onClose={() => setInviting(false)}
            onInvite={sendInvite}
          />
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.lg },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
}));
