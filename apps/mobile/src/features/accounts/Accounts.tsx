import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TabScreen } from '@/app/navigation';
import { useAccounts, useVpas } from '@/data/queries';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Dots, Heading, Monogram, Row } from '@/ui/Bits';
import { Icon } from '@/ui/Icon';
import { Page } from '@/ui/Page';
import { Failure, Skeleton } from '@/ui/States';
import { TAB_SPACE } from '@/ui/TabBar';

export function Accounts({ navigation }: TabScreen<'Accounts'>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const accounts = useAccounts();
  const vpas = useVpas();
  const primary = vpas.data?.find((vpa) => vpa.isPrimary);

  return (
    <Page title="Accounts" back="none">
      {accounts.isPending ? <Skeleton rows={2} /> : null}
      {accounts.isError && !accounts.data ? (
        <Failure error={accounts.error} onRetry={() => void accounts.refetch()} />
      ) : null}
      {accounts.data?.map((account) => (
        <View key={account.id}>
          <Row
            leading={<Monogram text={account.bankShort} size={54} />}
            title={account.bankName}
            detail={`${account.type === 'SAVINGS' ? 'Savings' : 'Current'} ${account.maskedNumber}${account.isDefault ? ', default' : ''}`}
            chevron
            onPress={() => navigation.navigate('Account', { accountId: account.id })}
          />
          <View style={styles.line}>
            <Dots />
          </View>
        </View>
      ))}
      <Row
        leading={
          <View style={[styles.add, { borderColor: theme.muted }]}>
            <Icon name="plus" color={theme.ink} />
          </View>
        }
        title="Link another account"
        onPress={() => navigation.navigate('ChooseBank', { adding: true })}
      />

      <Heading>Get paid</Heading>
      <Row
        icon="qr"
        title="Your code"
        detail="Show it to receive money"
        chevron
        onPress={() => navigation.navigate('MyCode')}
      />
      <View style={styles.line}>
        <Dots />
      </View>
      <Row
        icon="at"
        title="UPI IDs"
        detail={primary?.address ?? 'Loading'}
        chevron
        onPress={() => navigation.navigate('UpiIds')}
      />
      <View style={{ height: TAB_SPACE + insets.bottom - 32 }} />
    </Page>
  );
}

const styles = StyleSheet.create({
  line: { paddingHorizontal: GUTTER },
  add: {
    width: 54,
    height: 54,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
