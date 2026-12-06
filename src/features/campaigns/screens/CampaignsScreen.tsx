import { Stack, useRouter } from 'expo-router';
import { View } from 'react-native';

import { openOnWeb } from '@/lib/web';
import { makeStyles } from '@/theme';
import { Badge, Button, ListRow, Screen } from '@/ui';

import { useCampaigns } from '../api';
import { campaignStatus, reachLine } from '../model';

/** Campaigns (M11): status and reach. Creating and editing stay on the web. */
export function CampaignsScreen() {
  const styles = useStyles();
  const router = useRouter();
  const query = useCampaigns();

  return (
    <>
      <Stack.Screen options={{ title: 'Campaigns' }} />
      <Screen
        query={query}
        isEmpty={(rows) => rows.length === 0}
        empty={{
          title: 'No campaigns yet',
          body: 'Outbound campaigns are set up on the web.',
          action: <Button title="Open on web" onPress={() => openOnWeb('/app/designer/campaigns')} />,
        }}
      >
        {(rows) => (
          <View style={styles.content}>
            <View style={styles.group} testID="campaigns">
              {rows.map((row, index) => {
                const status = campaignStatus(row.status);
                return (
                  <ListRow
                    key={row.id}
                    title={row.name}
                    subtitle={reachLine(row)}
                    trailing={<Badge label={status.label} tone={status.tone} />}
                    chevron
                    onPress={() => router.push(`/campaigns/${row.id}`)}
                    separator={index < rows.length - 1}
                    testID={`campaign-${row.id}`}
                  />
                );
              })}
            </View>
          </View>
        )}
      </Screen>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.lg },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
}));
