import { View } from 'react-native';

import { formatDate } from '@/core/format';
import { openDocument, openOnWeb } from '@/lib/web';
import { useSession } from '@/stores/session';
import { makeStyles } from '@/theme';
import { Badge, BarList, Button, Card, ListRow, Screen, Section, Text } from '@/ui';

import { useBillingSummary, useInvoices } from '../api';
import { creditsText, invoiceAmount, invoiceLine, paymentBadge, usageBars } from '../model';
import { usePageContext } from '@/features/assistant';

/**
 * Billing (M11): balance, this month's usage, invoices (PDF in the in-app browser). Top-up happens
 * on the web: store rules don't allow buying credits in the app (01-scope §4).
 */
export function BillingScreen() {
  const styles = useStyles();
  const summary = useBillingSummary();
  usePageContext('billing');
  const invoices = useInvoices();
  const canTopUp = useSession((s) => Boolean(s.principal?.permissions?.includes('billing:top_up')));

  return (
    <Screen query={summary}>
      {(data) => (
        <View style={styles.content}>
          <Card style={[styles.balance, data.low_balance && styles.low]} testID="billing-balance">
            <Text variant="footnote" color="textMuted">
              Balance
            </Text>
            <Text variant="metric" tabular>
              {creditsText(data.balance)}
            </Text>
            {data.low_balance ? (
              <Text variant="footnote" color="critical" testID="billing-low">
                {`Running low. Below ${data.low_balance_threshold.toLocaleString()} credits, WhatsApp calls and graded tests may stop.`}
              </Text>
            ) : null}
            {canTopUp ? (
              <Button
                title="Top up on web"
                variant={data.low_balance ? 'primary' : 'secondary'}
                onPress={() => openOnWeb('/app/settings/billing')}
                testID="billing-top-up"
              />
            ) : null}
          </Card>

          <Section title={`Usage since ${formatDate(data.period_start, { day: 'numeric', month: 'short' })}`}>
            <Card style={styles.card}>
              <BarList items={usageBars(data)} empty="No conversations yet this month." testID="billing-usage" />
            </Card>
          </Section>

          <Section title="Invoices">
            <View style={styles.group} testID="billing-invoices">
              {invoices.data?.items.length ? (
                invoices.data.items.map((invoice, index, all) => {
                  const badge = paymentBadge(invoice);
                  return (
                    <ListRow
                      key={invoice.id}
                      title={`${invoice.number} · ${invoiceAmount(invoice)}`}
                      subtitle={invoiceLine(invoice)}
                      trailing={<Badge label={badge.label} tone={badge.tone} />}
                      chevron={Boolean(invoice.file_url)}
                      onPress={invoice.file_url ? () => void openDocument(invoice.file_url as string) : undefined}
                      separator={index < all.length - 1}
                      testID={`invoice-${invoice.id}`}
                    />
                  );
                })
              ) : (
                <Text variant="body" color="textMuted" style={styles.empty}>
                  {invoices.isPending ? 'Loading invoices…' : 'No invoices yet.'}
                </Text>
              )}
            </View>
          </Section>

          <Button
            title="Plans and payment methods on web"
            variant="ghost"
            onPress={() => openOnWeb('/app/settings/billing')}
          />
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.xxl },
  balance: { gap: t.space.sm, padding: t.space.lg },
  low: { borderColor: t.colors.critical },
  card: { padding: t.space.lg },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
  empty: { padding: t.space.lg },
}));
