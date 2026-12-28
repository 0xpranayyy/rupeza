import type { LinkedAccount } from '@rupeza/core';
import { StyleSheet, View } from 'react-native';
import type { TabScreen } from '@/app/navigation';
import { useAccounts, useVpas } from '@/data/queries';
import { useTheme } from '@/theme/ThemeProvider';
import { Group, Heading, Monogram, Row } from '@/ui/Bits';
import { Icon } from '@/ui/Icon';
import { Page } from '@/ui/Page';
import { Failure, Skeleton } from '@/ui/States';
import { t } from '@/i18n';

const kindOf = (account: LinkedAccount) =>
  `${account.type === 'SAVINGS' ? t('Savings') : t('Current')} ${account.maskedNumber}`;

export function Accounts({ navigation }: TabScreen<'Accounts'>) {
  const theme = useTheme();
  const accounts = useAccounts();
  const vpas = useVpas();
  const primary = vpas.data?.find((vpa) => vpa.isPrimary);

  return (
    <Page title={t('Accounts')} back="none">
      {accounts.isPending ? <Skeleton rows={2} /> : null}
      {accounts.isError && !accounts.data ? (
        <Failure error={accounts.error} onRetry={() => void accounts.refetch()} />
      ) : null}
      <Group>
        {accounts.data?.map((account) => (
          <Row
            key={account.id}
            leading={<Monogram text={account.bankShort} />}
            title={account.bankName}
            detail={account.isDefault ? t('{account}, default', { account: kindOf(account) }) : kindOf(account)}
            chevron
            onPress={() => navigation.navigate('Account', { accountId: account.id })}
          />
        ))}
        <Row
          leading={
            <View style={styles.add}>
              <Icon name="plus" color={theme.ink} />
            </View>
          }
          title={t('Link another account')}
          onPress={() => navigation.navigate('ChooseBank', { adding: true })}
        />
      </Group>

      <Heading>{t('Get paid')}</Heading>
      <Group>
        <Row
          icon="qr"
          title={t('Your code')}
          detail={t('Show it to receive money')}
          chevron
          onPress={() => navigation.navigate('MyCode')}
        />
        <Row
          icon="at"
          title={t('UPI IDs')}
          detail={primary?.address ?? t('Loading')}
          chevron
          onPress={() => navigation.navigate('UpiIds')}
        />
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({ add: { width: 44, alignItems: 'center' } });
