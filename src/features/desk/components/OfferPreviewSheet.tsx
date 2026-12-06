import { View } from 'react-native';

import { formatDate, humanize } from '@/core/format';
import { enumLabel } from '@/core/labels';
import { maskPII } from '@/core/pii';
import { makeStyles } from '@/theme';
import { Badge, Button, Section, Sheet, SkeletonRow, StatusBadge, Text } from '@/ui';

import { useScreenPop, type Offer } from '../api';

/** MOB-SCR-11 preview: the screen-pop before accepting (what the AI did, recent history). */
export function OfferPreviewSheet({
  offer,
  onClose,
  onAccept,
}: {
  offer: Offer | null;
  onClose: () => void;
  onAccept: (offer: Offer) => void;
}) {
  const styles = useStyles();
  const pop = useScreenPop(offer?.interaction_id ?? null);
  const data = pop.data;
  return (
    <Sheet visible={!!offer} onClose={onClose} title="Before you accept" testID="offer-preview">
      <View style={styles.body}>
        {!data ? (
          <SkeletonRow />
        ) : (
          <>
            {data.handoff_reason ? <Text variant="body">{`Why it came to you: ${data.handoff_reason}`}</Text> : null}
            <Section title="What the AI did">
              <View style={styles.list}>
                {data.tools.length ? (
                  data.tools.map((tool, i) => (
                    <View key={`${tool.tool_name}-${i}`} style={styles.row}>
                      <Text variant="body" style={styles.flex}>
                        {humanize(tool.tool_name)}
                      </Text>
                      <StatusBadge status={tool.status} />
                    </View>
                  ))
                ) : (
                  <Text variant="footnote" color="textMuted">
                    No tools were used.
                  </Text>
                )}
              </View>
            </Section>
            <Section title="Recent conversations">
              <View style={styles.list}>
                {data.recent_interactions.length ? (
                  data.recent_interactions.map((row) => (
                    <View key={row.id} style={styles.row}>
                      <Text variant="body" style={styles.flex}>
                        {[enumLabel('channel', row.channel), row.started_at ? formatDate(row.started_at) : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                      {row.disposition_code ? <Badge label={humanize(row.disposition_code)} /> : null}
                    </View>
                  ))
                ) : (
                  <Text variant="footnote" color="textMuted">
                    {data.from_number ? `First contact from ${maskPII(data.from_number)}.` : 'First contact.'}
                  </Text>
                )}
              </View>
            </Section>
          </>
        )}
        {offer ? (
          <Button
            title="Accept"
            variant="verified"
            onPress={() => {
              onAccept(offer);
              onClose();
            }}
            testID="offer-preview-accept"
          />
        ) : null}
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.xl, padding: t.sizes.gutter, paddingBottom: t.space.xxl },
  list: { gap: t.space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  flex: { flex: 1 },
}));
