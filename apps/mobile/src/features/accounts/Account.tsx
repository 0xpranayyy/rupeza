import { formatPaise } from '@rupeza/core';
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
import { Group, Monogram, Notice, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Page } from '@/ui/Page';
import { Confirm } from '@/ui/Sheet';
import { Failure, Skeleton } from '@/ui/States';
import { Text } from '@/ui/Text';
import { useBalance } from './useBalance';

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
      toast('Default account changed');
    },
  });
  const remove = useMutation({
    mutationFn: () => getProvider().unlinkAccount(accountId),
    onSuccess: () => {
      setRemoving(false);
      navigation.goBack();
      void refreshAccounts();
      toast('Account removed');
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
      <View style={styles.pad}>
        <View style={styles.summary}>
          <Monogram text={account.bankShort} size={64} raised />
          <Text muted align="center" style={styles.name}>
            {account.bankName} {account.maskedNumber}
          </Text>
          <Text
            variant={balance.balance ? 'poster' : 'display'}
            align="center"
            figures
            numberOfLines={1}
            adjustsFontSizeToFit
            accessibilityLiveRegion="polite"
          >
            {balance.balance ? formatPaise(balance.balance.available) : 'Balance hidden'}
          </Text>
        </View>
        <Button
          label={balance.balance ? 'Hide balance' : 'Check balance'}
          icon={balance.balance ? 'eyeOff' : 'eye'}
          onPress={balance.balance ? balance.hide : balance.ask}
        />
        {failure ? <Notice icon="help" tone="bad" title={failure.title} body={failure.body} /> : null}
      </View>
      <View style={styles.rows}>
        <Group>
          <Row title={account.holderName} detail="Account holder" />
          {account.isDefault ? (
            <Row icon="star" title="Default account" detail="Payments come from here unless you change it" />
          ) : (
            <Row
              icon="star"
              title="Make this the default"
              detail="Payments will come from here first"
              onPress={() => makeDefault.mutate()}
            />
          )}
          <Row icon="trash" title="Remove account" danger onPress={() => setRemoving(true)} />
        </Group>
      </View>
      <Confirm
        visible={removing}
        onClose={() => setRemoving(false)}
        title="Remove this account?"
        body={`You won’t be able to pay from ${account.bankName} ${account.maskedNumber}. The bank account itself isn’t affected, and past payments stay in Activity.`}
        action="Remove account"
        danger
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
        cancel="Keep it"
      />
      <ApprovalSheet
        visible={balance.asking}
        onClose={balance.cancel}
        title="Check your balance"
        summary={<Text muted>It hides again after 30 seconds.</Text>}
        approveLabel="Approve and show balance"
        busy={balance.busy}
        onApprove={balance.approve}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: GUTTER, gap: 12 },
  summary: { alignItems: 'center', gap: 2, paddingTop: 22, paddingBottom: 18 },
  name: { paddingTop: 14 },
  rows: { paddingTop: 22 },
});
