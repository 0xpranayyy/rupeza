import { useScrollToTop } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TabScreen } from '@/app/navigation';
import { useAccounts, usePayees, useTransactions } from '@/data/queries';
import { AccountCard } from '@/features/accounts/AccountCard';
import { useBalance } from '@/features/accounts/useBalance';
import { PaymentRow } from '@/features/activity/PaymentRow';
import { ApprovalSheet } from '@/features/pay/ApprovalSheet';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Group, Heading, TestBadge } from '@/ui/Bits';
import { Wordmark } from '@/ui/Brand';
import { Button, IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { OfflineBar } from '@/ui/Page';
import { Press } from '@/ui/Press';
import { Avatar } from '@/ui/Seal';
import { Empty, Failure, Skeleton } from '@/ui/States';
import { useTabSpace } from '@/ui/TabBar';
import { Text } from '@/ui/Text';
import { t } from '@/i18n';

const FACE = 62;

export function Home({ navigation }: TabScreen<'Home'>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const tabs = useTabSpace();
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
      <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
        <Wordmark color={theme.ink} />
        <TestBadge />
      </View>
      <OfflineBar />
      <ScrollView ref={scroller} contentContainerStyle={{ paddingBottom: tabs }} showsVerticalScrollIndicator={false}>
        <AccountCard account={account} balance={balance} />
        <View style={styles.actions}>
          <Button
            label={t('Scan and pay')}
            icon="scan"
            onPress={() => navigation.navigate('Scan')}
            style={styles.fill}
          />
          <IconButton icon="at" label={t('Pay a UPI ID')} size={60} onPress={() => navigation.navigate('UpiId')} />
          <IconButton icon="qr" label={t('Show your code')} size={60} onPress={() => navigation.navigate('MyCode')} />
        </View>

        <Heading action={t('See all')} onAction={() => navigation.navigate('Recipient')}>
          {t('People and shops')}
        </Heading>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.people}>
          <Press
            onPress={() => navigation.navigate('Recipient')}
            accessibilityLabel={t('Pay someone new')}
            style={styles.person}
          >
            <View style={[styles.add, { backgroundColor: theme.surface, borderColor: theme.rule }]}>
              <Icon name="plus" color={theme.ink} size={26} />
            </View>
            <Text variant="small" maxFontSizeMultiplier={1.3}>
              {t('New')}
            </Text>
          </Press>
          {payees.isPending
            ? [0, 1, 2, 3].map((index) => (
                <View key={index} style={styles.person} importantForAccessibility="no-hide-descendants">
                  <View style={[styles.add, { backgroundColor: theme.rule, borderColor: theme.rule }]} />
                </View>
              ))
            : null}
          {payees.data?.slice(0, 7).map((payee) => (
            <Press
              key={payee.vpa}
              onPress={() => navigation.navigate('Amount', { payee })}
              accessibilityLabel={t('Pay {name}', { name: payee.verifiedName })}
              style={styles.person}
            >
              <Avatar id={payee.vpa} name={payee.verifiedName} size={FACE} />
              <Text variant="small" numberOfLines={1} maxFontSizeMultiplier={1.3}>
                {payee.verifiedName.split(' ')[0]}
              </Text>
            </Press>
          ))}
        </ScrollView>

        <Heading
          action={payments.length > 0 ? t('See all') : undefined}
          onAction={() => navigation.navigate('Activity')}
        >
          {t('Recent payments')}
        </Heading>
        {recent.isPending ? <Skeleton rows={4} /> : null}
        {recent.isError && !recent.data ? <Failure error={recent.error} onRetry={() => void recent.refetch()} /> : null}
        {recent.data && payments.length === 0 ? (
          <Empty title={t('Nothing here yet')} body={t('Scan a test code to make your first payment.')} />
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
        title={t('Check your balance')}
        summary={
          <Text muted>
            {account ? `${account.bankName} ${account.maskedNumber}. ${t('It hides again after 30 seconds.')}` : ''}
          </Text>
        }
        approveLabel={t('Approve and show balance')}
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
    paddingBottom: 14,
  },
  actions: { flexDirection: 'row', gap: 10, paddingHorizontal: GUTTER, paddingTop: 14 },
  people: { paddingHorizontal: GUTTER - 4, gap: 6 },
  person: { width: FACE + 10, gap: 5, alignItems: 'center' },
  add: {
    width: FACE,
    height: FACE,
    borderRadius: FACE / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
