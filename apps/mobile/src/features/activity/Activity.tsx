import { useScrollToTop } from '@react-navigation/native';
import { formatPaise, paise, type Payment, type TransactionQuery } from '@rupeza/core';
import { useCallback, useDeferredValue, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View, type FlatListInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TabScreen } from '@/app/navigation';
import { useTransactions } from '@/data/queries';
import { formatDay } from '@/data/time';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Cell, Heading } from '@/ui/Bits';
import { Choices, Field } from '@/ui/Fields';
import { Page } from '@/ui/Page';
import { Empty, Failure, Skeleton } from '@/ui/States';
import { TAB_SPACE } from '@/ui/TabBar';
import { PaymentRow } from './PaymentRow';

type Filter = NonNullable<TransactionQuery['filter']>;
const FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'SENT', label: 'Paid' },
  { value: 'RECEIVED', label: 'Received' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'FAILED', label: 'Didn’t go through' },
] as const;

type Item =
  { key: string; day: string; spent?: string } | { key: string; payment: Payment; first: boolean; last: boolean };

export function Activity({ navigation }: TabScreen<'Activity'>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const deferred = useDeferredValue(search.trim());
  const query = useTransactions({ search: deferred || undefined, filter, limit: 20 });
  const list = useRef<FlatListInstance>(null);
  useScrollToTop(list as never);

  const plain = deferred === '' && filter === 'ALL';
  const items = useMemo(() => {
    const flat: Item[] = [];
    let last = '';
    const payments = query.data?.pages.flatMap((page) => page.items) ?? [];
    for (const payment of payments) {
      const day = formatDay(payment.createdAt);
      const first = day !== last;
      const previous = flat.at(-1);
      if (first) {
        if (previous && 'payment' in previous) previous.last = true;
        flat.push({ key: `day-${day}`, day });
      }
      last = day;
      flat.push({ key: payment.id, payment, first, last: false });
    }
    // A day still loading would show too little, so the last one waits until everything is here.
    const days = flat.filter((item) => 'day' in item);
    const whole = query.hasNextPage ? days.slice(0, -1) : days;
    for (const heading of plain ? whole : []) {
      const total = payments
        .filter((payment) => formatDay(payment.createdAt) === heading.day)
        .filter((payment) => payment.direction === 'SENT' && payment.status === 'SUCCESS')
        .reduce((sum, payment) => sum + payment.amount, 0);
      if (total > 0) heading.spent = `${formatPaise(paise(total))} paid`;
    }
    const end = flat.at(-1);
    if (end && 'payment' in end) end.last = true;
    return flat;
  }, [query.data, query.hasNextPage, plain]);
  const open = useCallback((paymentId: string) => navigation.navigate('Payment', { paymentId }), [navigation]);

  return (
    <Page title="Activity" back="none" fixed>
      <View style={styles.search}>
        <Field
          label="Search payments"
          hideLabel
          icon="search"
          placeholder="Name, note or amount"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
      </View>
      <Choices options={FILTERS} value={filter} onChange={setFilter} label="Filter payments" />
      {query.isPending ? (
        <Skeleton rows={7} />
      ) : query.isError && items.length === 0 ? (
        <Failure error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <FlatList
          ref={list}
          data={items}
          keyExtractor={(item) => item.key}
          renderItem={({ item }) =>
            'day' in item ? (
              <Heading aside={item.spent}>{item.day}</Heading>
            ) : (
              <Cell first={item.first} last={item.last}>
                <PaymentRow payment={item.payment} onOpen={open} grouped />
              </Cell>
            )
          }
          contentContainerStyle={{ paddingBottom: TAB_SPACE + insets.bottom }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onEndReached={() => query.hasNextPage && !query.isFetchingNextPage && void query.fetchNextPage()}
          onEndReachedThreshold={0.6}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching && !query.isFetchingNextPage}
              onRefresh={() => void query.refetch()}
              tintColor={theme.muted}
            />
          }
          ListFooterComponent={
            query.isFetchingNextPage ? <ActivityIndicator color={theme.muted} style={styles.more} /> : undefined
          }
          ListEmptyComponent={
            !plain ? (
              <Empty
                title="No matches"
                body="Nothing here fits that search."
                action="Clear search"
                onAction={() => {
                  setSearch('');
                  setFilter('ALL');
                }}
              />
            ) : (
              <Empty
                title="Nothing here yet"
                body="Your payments will show up here."
                action="Scan & pay"
                onAction={() => navigation.navigate('Scan')}
              />
            )
          }
        />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({ search: { paddingHorizontal: GUTTER, paddingBottom: 10 }, more: { padding: 20 } });
