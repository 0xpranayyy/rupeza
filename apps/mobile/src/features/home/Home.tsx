import { useScrollToTop } from '@react-navigation/native';
import { useCallback, useRef } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TabScreen } from '@/app/navigation';
import { useAccounts, usePayees, useTransactions } from '@/data/queries';
import { AccountCard } from '@/features/accounts/AccountCard';
import { useBalance } from '@/features/accounts/useBalance';
import { PaymentRow } from '@/features/activity/PaymentRow';
import { ApprovalSheet } from '@/features/pay/ApprovalSheet';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Avatar, Group, Heading, TestBadge } from '@/ui/Bits';
import { Wordmark } from '@/ui/Brand';
import { Button } from '@/ui/Button';
import { OfflineBar } from '@/ui/Page';
import { Press } from '@/ui/Press';
import { Empty, Failure, Skeleton } from '@/ui/States';
import { TAB_SPACE } from '@/ui/TabBar';
import { Text } from '@/ui/Text';

export function Home({ navigation }: TabScreen<'Home'>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const scroller = useRef<ScrollViewInstance>(null);
  useScrollToTop(scroller);

  const accounts = useAccounts();
  const account = accounts.data?.find((entry) => entry.isDefault);
  const balance = useBalance(account?.id);
  const payees = usePayees();
  const recent = useTransactions({ limit: 5 });
  const payments = recent.data?.pages[0]?.items ?? [];
  const open = useCallback((paymentId: string) => navigation.navigate('Payment', { paymentId }), [navigation]);

  return (
    <View style={[styles.fill, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.name === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingBottom: TAB_SPACE + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
          <Wordmark height={21} color={theme.ink} />
          <TestBadge />
        </View>
        <OfflineBar />
        <AccountCard account={account} balance={balance} />
        <View style={styles.actions}>
          <Button label="Scan and pay" icon="scan" onPress={() => navigation.navigate('Scan')} />
          <View style={styles.pair}>
            <Button
              label="Send"
              icon="send"
              kind="quiet"
              style={styles.half}
              onPress={() => navigation.navigate('Recipient')}
            />
            <Button
              label="Pay UPI ID"
              icon="at"
              kind="quiet"
              style={styles.half}
              onPress={() => navigation.navigate('UpiId')}
            />
          </View>
        </View>

        <Heading action="See all" onAction={() => navigation.navigate('Recipient')}>
          People and shops
        </Heading>
        {payees.isPending ? <Skeleton rows={1} /> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.people}>
          {payees.data?.slice(0, 7).map((payee) => (
            <Press
              key={payee.vpa}
              onPress={() => navigation.navigate('Amount', { payee })}
              accessibilityLabel={`Pay ${payee.verifiedName}`}
              style={styles.person}
            >
              <Avatar name={payee.verifiedName} vpa={payee.vpa} merchant={payee.isMerchant} size={56} />
              <Text variant="small" align="center" muted numberOfLines={1} maxFontSizeMultiplier={1.3}>
                {payee.verifiedName.split(' ')[0]}
              </Text>
            </Press>
          ))}
        </ScrollView>

        <Heading action={payments.length > 0 ? 'See all' : undefined} onAction={() => navigation.navigate('Activity')}>
          Recent payments
        </Heading>
        {recent.isPending ? <Skeleton rows={3} /> : null}
        {recent.isError && !recent.data ? <Failure error={recent.error} onRetry={() => void recent.refetch()} /> : null}
        {recent.data && payments.length === 0 ? (
          <Empty
            title="Nothing here yet"
            body="Scan a test code to make your first payment."
            action="Scan & pay"
            onAction={() => navigation.navigate('Scan')}
          />
        ) : null}
        <Group>
          {payments.map((payment) => (
            <PaymentRow key={payment.id} payment={payment} onOpen={open} />
          ))}
        </Group>
      </ScrollView>
      <ApprovalSheet
        visible={balance.asking}
        onClose={balance.cancel}
        title="Check your balance"
        summary={
          <Text muted>
            {account ? `${account.bankName} ${account.maskedNumber}. It hides again after 30 seconds.` : ''}
          </Text>
        }
        approveLabel="Approve and show balance"
        busy={balance.busy}
        onApprove={balance.approve}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: GUTTER,
    paddingBottom: 6,
  },
  actions: { paddingHorizontal: GUTTER, paddingTop: 14, gap: 10 },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, minHeight: 54, paddingHorizontal: 12 },
  people: { paddingHorizontal: GUTTER - 6, gap: 4, paddingTop: 4 },
  person: { width: 76, alignItems: 'center', gap: 7, paddingVertical: 4 },
});
