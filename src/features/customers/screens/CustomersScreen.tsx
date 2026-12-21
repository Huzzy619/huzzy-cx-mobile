import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, View } from 'react-native';

import { useDebounced } from '@/lib/hooks/useDebounced';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, ListRow, Screen, SearchField } from '@/ui';

import { customerRows, useCustomers, type Customer } from '../api';

/** MOB-SCR-42 search: name or reference, server-side, debounced; readable offline from cache. */
export function CustomersScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const q = useDebounced(search, 350);
  const query = useCustomers(q);
  const rows = useMemo(() => customerRows(query.data?.pages), [query.data]);

  return (
    <>
      <View style={styles.controls}>
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder="Name or reference"
          testID="customers-search"
        />
      </View>
      <Screen
        query={{ ...query, data: query.data ? rows : undefined }}
        scroll={false}
        isEmpty={(data) => data.length === 0}
        empty={
          q
            ? { title: 'No matches', body: 'Try part of the name or the CRM reference.' }
            : { title: 'No customers yet' }
        }
      >
        {(data) => (
          <FlashList<Customer>
            data={data}
            keyExtractor={(c) => c.id}
            renderItem={({ item, index }) => (
              <ListRow
                mark={{ record: `customer:${item.id}` }}
                title={item.display_name || 'Unnamed customer'}
                subtitle={item.external_reference || undefined}
                leading={<Avatar name={item.display_name || '?'} size={36} />}
                chevron
                separator={index < data.length - 1}
                onPress={() => router.push(`/customers/${item.id}`)}
                testID={`customer-${item.id}`}
              />
            )}
            contentInsetAdjustmentBehavior="automatic"
            onEndReached={() => {
              if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
            }}
            onEndReachedThreshold={0.6}
            refreshControl={
              <RefreshControl
                refreshing={query.isRefetching && !query.isFetchingNextPage}
                onRefresh={() => void query.refetch()}
                tintColor={theme.colors.textMuted}
              />
            }
            ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator style={styles.footer} /> : null}
            testID="customers-list"
          />
        )}
      </Screen>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  controls: { paddingHorizontal: t.sizes.gutter, paddingTop: t.space.md, paddingBottom: t.space.sm },
  footer: { paddingVertical: t.space.xl },
}));
