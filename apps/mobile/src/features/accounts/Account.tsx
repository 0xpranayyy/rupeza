import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { refreshAccounts, useAccounts } from '@/data/queries';
import { toast } from '@/data/toast';
import { ApprovalSheet } from '@/features/pay/ApprovalSheet';
import { getProvider } from '@/providers';
import { GUTTER } from '@/theme/tokens';
import { Group, Notice, Row } from '@/ui/Bits';
import { Page } from '@/ui/Page';
import { Confirm } from '@/ui/Sheet';
import { Failure, Skeleton } from '@/ui/States';
import { Text } from '@/ui/Text';
import { AccountCard } from './AccountCard';
import { useBalance } from './useBalance';
import { t } from '@/i18n';

export function Account({ navigation, route }: RootScreen<'Account'>) {
  const { accountId } = route.params;
  const accounts = useAccounts();
  const account = accounts.data?.find((entry) => entry.id === accountId);
  const balance = useBalance(accountId);
  const [removing, setRemoving] = useState(false);

  const makeDefault = useMutation({
    mutationFn: () => getProvider().setDefaultAccount(accountId),
    onSuccess: async () => {
      haptic.success();
      await refreshAccounts();
      toast(t('Default account changed'));
    },
  });
  const remove = useMutation({
    mutationFn: () => getProvider().unlinkAccount(accountId),
    onSuccess: () => {
      setRemoving(false);
      navigation.goBack();
      void refreshAccounts();
      toast(t('Account removed'));
    },
    onError: () => setRemoving(false),
  });
  const error = remove.error ?? makeDefault.error ?? balance.error;
  const failure = error ? describeError(error) : null;

  if (!account)
    return (
      <Page>
        {accounts.isPending ? (
          <Skeleton rows={3} />
        ) : (
          <Failure error={accounts.error} onRetry={() => void accounts.refetch()} />
        )}
      </Page>
    );

  return (
    <Page>
      <AccountCard account={account} balance={balance} />
      {failure ? (
        <View style={styles.failure}>
          <Notice icon="help" tone="bad" title={failure.title} body={failure.body} />
        </View>
      ) : null}
      <View style={styles.rows}>
        <Group>
          <Row title={account.holderName} detail={t('Account holder')} icon="person" />
          {account.isDefault ? (
            <Row icon="star" title={t('Default account')} detail={t('Payments come from here first')} />
          ) : (
            <Row
              icon="star"
              title={t('Make this the default')}
              detail={t('Payments will come from here first')}
              onPress={() => makeDefault.mutate()}
            />
          )}
          <Row icon="trash" title={t('Remove account')} danger onPress={() => setRemoving(true)} />
        </Group>
      </View>
      <Confirm
        visible={removing}
        onClose={() => setRemoving(false)}
        title={t('Remove this account?')}
        body={t(
          'You won’t be able to pay from {account}. The bank account itself isn’t affected, and past payments stay in Activity.',
          { account: `${account.bankName} ${account.maskedNumber}` },
        )}
        action={t('Remove account')}
        danger
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
        cancel={t('Keep it')}
      />
      <ApprovalSheet
        visible={balance.asking}
        onClose={balance.cancel}
        title={t('Check your balance')}
        summary={<Text muted>{t('It hides again after 30 seconds.')}</Text>}
        approveLabel={t('Approve and show balance')}
        busy={balance.busy}
        onApprove={balance.approve}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  failure: { paddingHorizontal: GUTTER, paddingTop: 14 },
  rows: { paddingTop: 14 },
});
