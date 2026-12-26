import type { DiscoveredAccount } from '@rupeza/core';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { refreshAccounts, refreshPayments, useAccounts } from '@/data/queries';
import { useSession } from '@/data/session';
import { toast } from '@/data/toast';
import { getProvider } from '@/providers';
import { toUpiError } from '@rupeza/core';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Dots, Monogram, Notice, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Page } from '@/ui/Page';
import { Empty, Failure, Skeleton } from '@/ui/States';

export function ChooseAccount({ navigation, route }: RootScreen<'ChooseAccount'>) {
  const { bank, adding } = route.params;
  const theme = useTheme();
  const [chosen, setChosen] = useState<DiscoveredAccount | null>(null);
  const sync = useSession((state) => state.sync);
  const linked = useAccounts().data ?? [];
  const found = useQuery({
    queryKey: ['discover', bank.id],
    queryFn: () => getProvider().discoverAccounts(bank.id),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const link = useMutation({
    mutationFn: async (account: DiscoveredAccount) => {
      await getProvider().linkAccount(account);
      await refreshAccounts();
      refreshPayments();
      if (!adding) await sync();
    },
    onSuccess: () => {
      haptic.success();
      if (adding) {
        toast('Account linked');
        navigation.popTo('Tabs', { screen: 'Accounts' });
      }
    },
  });
  const none = found.isError && toUpiError(found.error).code === 'NO_ACCOUNTS';
  const failure = link.error ? describeError(link.error) : null;

  return (
    <Page
      title={found.isPending ? 'Looking for accounts' : found.data ? 'Choose an account' : bank.name}
      intro={found.data ? `Found at ${bank.name}` : undefined}
      footer={
        found.data ? (
          <Button
            label="Link account"
            onPress={() => chosen && link.mutate(chosen)}
            disabled={!chosen}
            loading={link.isPending}
          />
        ) : undefined
      }
    >
      {found.isPending ? <Skeleton rows={2} /> : null}
      {none ? (
        <Empty
          picture="bank"
          tone="sky"
          title="No account here"
          body={`${bank.name} has no account on your number.`}
          action="Try another bank"
          onAction={() => navigation.goBack()}
        />
      ) : found.isError ? (
        <Failure error={found.error} onRetry={() => void found.refetch()} />
      ) : null}
      {found.data?.map((account) => {
        const already = linked.some((entry) => entry.id === account.id);
        const selected = chosen?.id === account.id;
        const detail = already
          ? 'Already linked'
          : `${account.type === 'SAVINGS' ? 'Savings' : 'Current'}, ${account.holderName}`;
        return (
          <View key={account.id}>
            <Row
              leading={<Monogram text={bank.short} />}
              title={account.maskedNumber}
              detail={detail}
              selected={selected}
              label={`${account.type === 'SAVINGS' ? 'Savings' : 'Current'} account ending ${account.maskedNumber.slice(-4)}. ${detail}`}
              onPress={already ? undefined : () => setChosen(account)}
              trailing={
                <View
                  style={[
                    styles.radio,
                    {
                      borderColor: selected ? theme.ink : theme.muted,
                      backgroundColor: selected ? theme.ink : 'transparent',
                      opacity: already ? 0 : 1,
                    },
                  ]}
                >
                  {selected ? <Icon name="check" size={16} color={theme.background} weight={3} /> : null}
                </View>
              }
            />
            <View style={styles.pad}>
              <Dots />
            </View>
          </View>
        );
      })}
      {failure ? (
        <View style={[styles.pad, styles.gap]}>
          <Notice icon="help" tone="bad" title={failure.title} body={failure.body} />
        </View>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: GUTTER },
  gap: { paddingTop: 16 },
  radio: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.8, alignItems: 'center', justifyContent: 'center' },
});
