import { useScrollToTop } from '@react-navigation/native';
import { formatPaise } from '@rupeza/core';
import { useCallback, useRef } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TabScreen } from '@/app/navigation';
import { describeError } from '@/data/copy';
import { useAccounts, usePayees, useTransactions } from '@/data/queries';
import { useBalance } from '@/features/accounts/useBalance';
import { PaymentRow } from '@/features/activity/PaymentRow';
import { ApprovalSheet } from '@/features/pay/ApprovalSheet';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Avatar, Group, Heading, TestBadge } from '@/ui/Bits';
import { Wordmark } from '@/ui/Brand';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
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

  const amount = balance.balance ? formatPaise(balance.balance.available) : null;
  const trouble = balance.error ? describeError(balance.error).title : null;

  return (
    <View style={[styles.fill, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.name === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingBottom: TAB_SPACE + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
          <Wordmark height={23} color={theme.ink} />
          <TestBadge />
        </View>
        <OfflineBar />
        <View style={styles.balance}>
          <Text muted align="center">
            {account ? `${account.bankName} ${account.maskedNumber}` : 'Your account'}
          </Text>
          <Text
            variant={trouble && !amount ? 'title' : 'poster'}
            align="center"
            figures
            numberOfLines={1}
            adjustsFontSizeToFit
            accessibilityLiveRegion="polite"
            accessibilityLabel={amount ?? trouble ?? 'Balance hidden'}
          >
            {amount ?? trouble ?? '₹••••••'}
          </Text>
          <Press
            onPress={amount ? balance.hide : balance.ask}
            accessibilityLabel={amount ? 'Hide balance' : 'Check balance'}
            hitSlop={6}
            style={[styles.reveal, { backgroundColor: theme.sunken }]}
          >
            <Icon name={amount ? 'eyeOff' : 'eye'} color={theme.muted} size={20} />
            <Text variant="small" muted>
              {amount ? 'Hide balance' : 'Check balance'}
            </Text>
          </Press>
        </View>
        <View style={styles.actions}>
          <Button label="Scan and pay" icon="scan" onPress={() => navigation.navigate('Scan')} />
          <View style={styles.pair}>
            <Button label="Send" kind="quiet" style={styles.half} onPress={() => navigation.navigate('Recipient')} />
            <Button label="Pay UPI ID" kind="quiet" style={styles.half} onPress={() => navigation.navigate('UpiId')} />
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
              <Avatar name={payee.verifiedName} vpa={payee.vpa} merchant={payee.isMerchant} size={58} />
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
  balance: { alignItems: 'center', paddingHorizontal: GUTTER, paddingTop: 40, paddingBottom: 38, gap: 2 },
  reveal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
    borderRadius: 20,
    paddingHorizontal: 16,
    marginTop: 8,
  },
  actions: { paddingHorizontal: GUTTER, gap: 10 },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, paddingHorizontal: 12 },
  people: { paddingHorizontal: GUTTER - 6, gap: 4, paddingTop: 4 },
  person: { width: 80, alignItems: 'center', gap: 7, paddingVertical: 4 },
});
