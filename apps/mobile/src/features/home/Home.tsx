import { useScrollToTop } from '@react-navigation/native';
import { formatPaise, speakPaise } from '@rupeza/core';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TabScreen } from '@/app/navigation';
import { describeError } from '@/data/copy';
import { useAccounts, usePayees, useTransactions } from '@/data/queries';
import { useBalance } from '@/features/accounts/useBalance';
import { PaymentRow } from '@/features/activity/PaymentRow';
import { ApprovalSheet } from '@/features/pay/ApprovalSheet';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, LINE } from '@/theme/tokens';
import { Group, Heading, TestBadge } from '@/ui/Bits';
import { Wordmark } from '@/ui/Brand';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { OfflineBar } from '@/ui/Page';
import { Press } from '@/ui/Press';
import { Empty, Failure, Skeleton } from '@/ui/States';
import { FONT, Text } from '@/ui/Text';

const TILE = { width: 76, height: 62 };

export function Home({ navigation }: TabScreen<'Home'>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const scroller = useRef<ScrollViewInstance>(null);
  useScrollToTop(scroller);

  const accounts = useAccounts();
  const account = accounts.data?.find((entry) => entry.isDefault);
  const balance = useBalance(account?.id);
  const shown = balance.balance;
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
      <ScrollView ref={scroller} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Heading action="See all" onAction={() => navigation.navigate('Recipient')}>
          Pay someone
        </Heading>
        <View style={styles.strip}>
          <View style={[styles.line, { backgroundColor: theme.ink }]} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.people}>
            <Press
              onPress={() => navigation.navigate('Recipient')}
              accessibilityLabel="Pay someone new"
              style={styles.person}
            >
              <View style={[styles.tile, { backgroundColor: theme.soft }]}>
                <Icon name="plus" color={theme.ink} size={30} />
              </View>
              <Text variant="small" maxFontSizeMultiplier={1.3}>
                New
              </Text>
            </Press>
            {payees.data?.slice(0, 7).map((payee) => (
              <Press
                key={payee.vpa}
                onPress={() => navigation.navigate('Amount', { payee })}
                accessibilityLabel={`Pay ${payee.verifiedName}`}
                style={styles.person}
              >
                <View style={[styles.tile, { backgroundColor: theme.soft }]}>
                  <Text maxFontSizeMultiplier={1} style={styles.letter}>
                    {payee.verifiedName[0]}
                  </Text>
                </View>
                <Text variant="small" numberOfLines={1} maxFontSizeMultiplier={1.3}>
                  {payee.verifiedName.split(' ')[0]}
                </Text>
              </Press>
            ))}
          </ScrollView>
        </View>

        <Press
          give={0.985}
          onPress={shown ? balance.hide : balance.ask}
          disabled={!account}
          accessibilityLabel={shown ? 'Hide balance' : 'Check balance'}
          accessibilityHint={shown ? speakPaise(shown.available) : undefined}
          style={[styles.account, { borderColor: theme.rule }]}
        >
          <Text style={styles.fill} numberOfLines={1}>
            {account ? `${account.bankName} ${account.maskedNumber.slice(-4)}` : 'Your account'}
          </Text>
          <Text variant="strong" figures accessibilityLiveRegion="polite">
            {shown
              ? formatPaise(shown.available)
              : balance.error
                ? describeError(balance.error).title
                : 'Check balance'}
          </Text>
          <Icon name={shown ? 'eyeOff' : 'chevron'} color={theme.muted} size={19} />
        </Press>

        <Heading action={payments.length > 0 ? 'See all' : undefined} onAction={() => navigation.navigate('Activity')}>
          Recent payments
        </Heading>
        {recent.isPending ? <Skeleton rows={4} /> : null}
        {recent.isError && !recent.data ? <Failure error={recent.error} onRetry={() => void recent.refetch()} /> : null}
        {recent.data && payments.length === 0 ? (
          <Empty title="Nothing here yet" body="Scan a test code to make your first payment." />
        ) : null}
        <Group>
          {payments.map((payment) => (
            <PaymentRow key={payment.id} payment={payment} onOpen={open} />
          ))}
        </Group>
      </ScrollView>
      <View style={styles.dock}>
        <Button label="Scan and pay" icon="scan" onPress={() => navigation.navigate('Scan')} />
      </View>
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
    paddingBottom: 4,
  },
  content: { paddingBottom: 12 },
  strip: { marginTop: 8 },
  line: { position: 'absolute', top: 0, left: 0, right: 0, height: LINE.strip, zIndex: 1 },
  people: { paddingHorizontal: GUTTER, gap: 8 },
  person: { width: TILE.width, gap: 6 },
  tile: { ...TILE, paddingLeft: 10, justifyContent: 'center', overflow: 'hidden' },
  letter: { fontFamily: FONT.medium, fontSize: 48, lineHeight: 60 },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: GUTTER,
    marginTop: 18,
    minHeight: 56,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  dock: { paddingHorizontal: GUTTER, paddingVertical: 12 },
});
