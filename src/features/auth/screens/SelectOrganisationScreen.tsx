import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ApiError } from '@/api';
import { roleLabel } from '@/core/roles';
import { completeSignIn } from '@/lib/auth';
import { useSession } from '@/stores/session';
import { makeStyles } from '@/theme';
import { Avatar, Icon, ListRow, SkeletonRow, Text, toast } from '@/ui';

import { listOrganisations, switchOrganisation, type OrganisationChoice } from '../api';
import { challengeFrom, useAuthFlow } from '../flow';
import { AuthScaffold } from './AuthScaffold';

/**
 * MOB-SCR-03. After sign-in: one organisation → straight to the landing tab; several → choose.
 * Also reachable from Account to switch.
 */
export function SelectOrganisationScreen({ switching = false }: { switching?: boolean }) {
  const styles = useStyles();
  const router = useRouter();
  const principal = useSession((s) => s.principal);
  const [orgs, setOrgs] = useState<OrganisationChoice[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    listOrganisations()
      .then((items) => {
        if (!live) return;
        const active = items.filter((o) => o.status === 'active');
        if (!switching && active.length <= 1) router.replace('/start');
        else setOrgs(active);
      })
      .catch(() => live && router.replace('/start'));
    return () => {
      live = false;
    };
  }, [router, switching]);

  if (!principal) return <Redirect href="/login" />;

  async function choose(org: OrganisationChoice) {
    if (org.organisation_id === principal?.organisationId) {
      router.replace('/start');
      return;
    }
    setBusyId(org.organisation_id);
    try {
      const tokens = await switchOrganisation(org.organisation_id);
      const challenge = challengeFrom(tokens);
      if (challenge) {
        useAuthFlow.getState().setChallenge(challenge);
        router.push('/mfa');
        return;
      }
      await completeSignIn(tokens);
      router.replace('/start');
    } catch (e) {
      toast({ kind: 'error', message: e instanceof ApiError ? e.message : "Couldn't switch organisation." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AuthScaffold title="Choose an organisation" subtitle="You can switch later from your account." testID="select-org">
      <View style={styles.group}>
        {orgs === null
          ? [0, 1, 2].map((i) => <SkeletonRow key={i} />)
          : orgs.map((org, i) => (
              <ListRow
                key={org.organisation_id}
                title={org.organisation_name}
                subtitle={roleLabel(org.role)}
                leading={<Avatar name={org.organisation_name} />}
                trailing={
                  org.organisation_id === principal.organisationId ? (
                    <Icon name="check" color="brandText" accessibilityLabel="Current" />
                  ) : busyId === org.organisation_id ? (
                    <Text variant="footnote" color="textMuted">
                      Switching…
                    </Text>
                  ) : undefined
                }
                separator={i < orgs.length - 1}
                onPress={() => choose(org)}
                testID={`org-${org.organisation_slug}`}
              />
            ))}
      </View>
    </AuthScaffold>
  );
}

const useStyles = makeStyles((t) => ({
  group: { borderRadius: t.radius.card, overflow: 'hidden' },
}));
