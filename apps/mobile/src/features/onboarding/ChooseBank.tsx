import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { useBanks } from '@/data/queries';
import { useSession } from '@/data/session';
import { GUTTER } from '@/theme/tokens';
import { Group, Monogram, Row } from '@/ui/Bits';
import { Field } from '@/ui/Fields';
import { Page } from '@/ui/Page';
import { Empty, Failure, Skeleton } from '@/ui/States';

export function ChooseBank({ navigation, route }: RootScreen<'ChooseBank'>) {
  const adding = route.params?.adding;
  const [search, setSearch] = useState('');
  const banks = useBanks();
  const signOut = useSession((state) => state.signOut);
  const shown = banks.data?.filter((bank) => bank.name.toLowerCase().includes(search.trim().toLowerCase())) ?? [];

  return (
    <Page
      title="Choose your bank"
      intro="We’ll look for accounts on your number. These banks are made up for testing."
      onBack={adding ? undefined : () => void signOut()}
    >
      <View style={styles.search}>
        <Field
          label="Search banks"
          hideLabel
          icon="search"
          placeholder="Search banks"
          value={search}
          onChangeText={setSearch}
        />
      </View>
      {banks.isPending ? <Skeleton /> : null}
      {banks.isError ? <Failure error={banks.error} onRetry={() => void banks.refetch()} /> : null}
      {banks.data && shown.length === 0 ? (
        <Empty
          title="No bank by that name"
          body="Check the spelling or clear your search."
          action="Clear search"
          onAction={() => setSearch('')}
        />
      ) : null}
      <Group>
        {shown.map((bank) => (
          <Row
            key={bank.id}
            leading={<Monogram text={bank.short} />}
            title={bank.name}
            chevron
            onPress={() => navigation.navigate('ChooseAccount', { bank, adding })}
          />
        ))}
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({
  search: { paddingHorizontal: GUTTER, paddingBottom: 16 },
});
