import { isValidVpa, normalizeVpa, type VerifiedPayee } from '@rupeza/core';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { usePayees } from '@/data/queries';
import { GUTTER } from '@/theme/tokens';
import { Cell, Group, Monogram, Row } from '@/ui/Bits';
import { Choices, Field } from '@/ui/Fields';
import { Page } from '@/ui/Page';
import { Avatar } from '@/ui/Seal';
import { Empty, Failure, Skeleton } from '@/ui/States';

type Kind = 'ALL' | 'PEOPLE' | 'SHOPS';
const KINDS = [
  { value: 'ALL', label: 'Everyone' },
  { value: 'PEOPLE', label: 'People' },
  { value: 'SHOPS', label: 'Shops' },
] as const;

export function Recipient({ navigation }: RootScreen<'Recipient'>) {
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<Kind>('ALL');
  const payees = usePayees();
  const term = search.trim().toLowerCase();
  const shown = (payees.data ?? []).filter(
    (payee) =>
      (kind === 'ALL' || payee.isMerchant === (kind === 'SHOPS')) &&
      (!term || payee.verifiedName.toLowerCase().includes(term) || payee.vpa.includes(term)),
  );
  const listed = payees.data?.some((payee) => payee.vpa === term);
  const address = isValidVpa(term) && !listed ? normalizeVpa(term) : undefined;
  const open = (payee: VerifiedPayee) => navigation.navigate('Amount', { payee });

  return (
    <Page title="Who are you paying?" fixed>
      <View style={styles.search}>
        <Field
          label="Search by name or UPI ID"
          hideLabel
          icon="search"
          placeholder="Name or UPI ID"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
        />
      </View>
      <Choices options={KINDS} value={kind} onChange={setKind} label="Show" />
      {payees.isPending ? (
        <Skeleton rows={6} />
      ) : payees.isError ? (
        <Failure error={payees.error} onRetry={() => void payees.refetch()} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(payee) => payee.vpa}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <View style={styles.header}>
              <Group>
                <Row
                  leading={<Monogram text="@" />}
                  title={address ? `Pay ${address}` : 'Enter a UPI ID'}
                  detail={address ? 'We’ll check whose it is first' : 'For someone who isn’t listed'}
                  chevron
                  onPress={() => navigation.navigate('UpiId', address ? { vpa: address } : undefined)}
                />
              </Group>
            </View>
          }
          ListEmptyComponent={
            address ? undefined : (
              <Empty
                title="No one by that name"
                body="Check the spelling, or enter their UPI ID."
                action="Enter a UPI ID"
                onAction={() => navigation.navigate('UpiId')}
              />
            )
          }
          renderItem={({ item, index }) => (
            <Cell first={index === 0} last={index === shown.length - 1}>
              <Row
                leading={<Avatar id={item.vpa} name={item.verifiedName} />}
                title={item.verifiedName}
                detail={item.vpa}
                onPress={() => open(item)}
              />
            </Cell>
          )}
        />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  search: { paddingHorizontal: GUTTER, paddingBottom: 10 },
  list: { paddingTop: 8, paddingBottom: 48 },
  header: { paddingBottom: 14 },
});
