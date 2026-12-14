import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { View } from 'react-native';

import { formatDate } from '@/core/format';
import { ConversationRow, rowsOf, useConversations } from '@/features/conversations';
import { usePrivateScreen } from '@/lib/privacy';
import { useSession } from '@/stores/session';
import { makeStyles } from '@/theme';
import { Avatar, Badge, MaskedValue, Screen, Section, SkeletonRow, Text } from '@/ui';

import { canReveal, IDENTIFIER_LABEL, revealIdentifier, useCustomer, type CustomerDetail } from '../api';
import { usePageContext } from '@/features/assistant';

/** MOB-SCR-42 profile: masked identifiers with an audited reveal, and the conversation history. */
export function CustomerScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  usePrivateScreen(`customer-${id}`);
  const customer = useCustomer(id);
  usePageContext('customer', {
    entity: { type: 'customer', id, label: customer.data?.display_name || 'This customer' },
  });
  return <Screen query={customer}>{(data) => <Profile customer={data} />}</Screen>;
}

function Profile({ customer }: { customer: CustomerDetail }) {
  const styles = useStyles();
  const router = useRouter();
  const permissions = useSession((s) => s.principal?.permissions);
  const reveal = canReveal(permissions);
  const history = useConversations({ view: 'all', q: '', channel: null, status: null, customerId: customer.id });
  const rows = useMemo(() => rowsOf(history.data?.pages), [history.data]);
  const open = useCallback((cid: string) => router.push(`/conversations/${cid}`), [router]);

  return (
    <View style={styles.content}>
      <View style={styles.head}>
        <Avatar name={customer.display_name || '?'} size={56} />
        <View style={styles.flex}>
          <Text variant="title">{customer.display_name || 'Unnamed customer'}</Text>
          <Text variant="footnote" color="textMuted">
            {[customer.external_reference, `Since ${formatDate(customer.created_at)}`].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>

      <Section title="Identifiers">
        <View style={styles.group}>
          {customer.identifiers?.length ? (
            customer.identifiers.map((identifier) => (
              <View key={identifier.id} style={styles.identifier}>
                <View style={styles.flex}>
                  <Text variant="caption" color="textMuted">
                    {IDENTIFIER_LABEL[identifier.identifier_type] ?? 'Identifier'}
                  </Text>
                  <MaskedValue
                    masked={identifier.masked}
                    onReveal={reveal ? () => revealIdentifier(customer.id, identifier.id) : undefined}
                  />
                </View>
                {identifier.verified ? <Badge label="Verified" tone="verified" icon="verified" /> : null}
              </View>
            ))
          ) : (
            <Text variant="body" color="textMuted" style={styles.identifier}>
              No phone or CRM ID on file.
            </Text>
          )}
        </View>
        {!reveal && customer.identifiers?.length ? (
          <Text variant="footnote" color="textMuted" style={styles.note}>
            Full numbers are visible to supervisors and admins.
          </Text>
        ) : null}
      </Section>

      <Section title="Conversations">
        <View style={styles.group}>
          {history.isPending ? (
            <SkeletonRow />
          ) : rows.length ? (
            rows.slice(0, 20).map((row) => <ConversationRow key={row.id} row={row} onPress={open} />)
          ) : (
            <Text variant="body" color="textMuted" style={styles.identifier}>
              No conversations yet.
            </Text>
          )}
        </View>
      </Section>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.xxl },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg },
  flex: { flex: 1, gap: t.space.xxs },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
  identifier: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, padding: t.space.lg },
  note: { marginTop: t.space.sm, marginHorizontal: t.space.xs },
}));
