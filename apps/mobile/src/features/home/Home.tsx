import { useScrollToTop } from '@react-navigation/native';
import { formatPaise } from '@rupeza/core';
import { useCallback, useRef } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TabScreen } from '@/app/navigation';
import { Picture } from '@/art/Scenes';
import { describeError } from '@/data/copy';
import { useAccounts, usePayees, useTransactions } from '@/data/queries';
import { useBalance } from '@/features/accounts/useBalance';
import { PaymentRow } from '@/features/activity/PaymentRow';
import { ApprovalSheet } from '@/features/pay/ApprovalSheet';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, type Scene } from '@/theme/tokens';
import { Avatar, Heading, TestBadge } from '@/ui/Bits';
import { Wordmark } from '@/ui/Brand';
import { RoundButton } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { OfflineBar, SceneBackdrop } from '@/ui/Page';
import { Press } from '@/ui/Press';
import { Empty, Failure, Skeleton } from '@/ui/States';
import { TAB_SPACE } from '@/ui/TabBar';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';

function Side({ icon, label, scene, onPress }: { icon: IconName; label: string; scene: Scene; onPress: () => void }) {
  return (
    <Press
      onPress={onPress}
      accessibilityLabel={label}
      give={0.94}
      style={[styles.side, { backgroundColor: scene.raised }]}
    >
      <Icon name={icon} color={scene.onDeep} size={26} weight={2.1} />
      <Text variant="small" color={scene.onDeep} maxFontSizeMultiplier={1.15}>
        {label}
      </Text>
    </Press>
  );
}

export function Home({ navigation }: TabScreen<'Home'>) {
  const theme = useTheme();
  const scene = theme.scenes.vermilion;
  const insets = useSafeAreaInsets();
  const { width, short } = useFrame();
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
      <StatusBar style="dark" />
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingBottom: TAB_SPACE + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        {/* Keeps the scene's colour behind an overscroll on iOS. */}
        <View style={[styles.overscroll, { backgroundColor: scene.wash }]} />
        <View style={[styles.hero, { backgroundColor: scene.deep }]}>
          <SceneBackdrop scene={scene} ribbons="brand" stops={[0, 0.42, 0.68, 1]} />
          <View style={[styles.top, { paddingTop: insets.top + 16 }]}>
            <Wordmark height={25} color={scene.onWash} />
            <TestBadge scene={scene} />
          </View>
          <OfflineBar />
          <View style={styles.picture}>
            <Picture name="counter" width={short ? width * 0.72 : width - 34} />
          </View>
          <View style={styles.balance}>
            <View style={styles.fill}>
              <Text variant="small" color={scene.bright}>
                {account ? `${account.bankName} ${account.maskedNumber}` : 'Your account'}
              </Text>
              <Text variant="title" color={scene.onDeep} figures accessibilityLiveRegion="polite">
                {amount ?? trouble ?? 'Check balance'}
              </Text>
            </View>
            <RoundButton
              icon={amount ? 'eyeOff' : 'eye'}
              label={amount ? 'Hide balance' : 'Check balance'}
              fill={scene.raised}
              color={scene.onDeep}
              onPress={amount ? balance.hide : balance.ask}
            />
          </View>
          <View style={styles.controls}>
            <Side icon="at" label="UPI ID" scene={scene} onPress={() => navigation.navigate('UpiId')} />
            <Press
              onPress={() => navigation.navigate('Scan')}
              accessibilityLabel="Scan and pay"
              style={[styles.scan, { backgroundColor: scene.bright }]}
            >
              <Icon name="scan" color={scene.onBright} size={28} weight={2.4} />
              <Text variant="heading" color={scene.onBright} maxFontSizeMultiplier={1.2}>
                Scan & pay
              </Text>
            </Press>
            <Side icon="send" label="Send" scene={scene} onPress={() => navigation.navigate('Recipient')} />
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
              <Avatar name={payee.verifiedName} vpa={payee.vpa} merchant={payee.isMerchant} size={62} />
              <Text variant="small" align="center" numberOfLines={1} maxFontSizeMultiplier={1.3}>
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
        {payments.map((payment) => (
          <PaymentRow key={payment.id} payment={payment} onOpen={open} />
        ))}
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
        scene={scene}
        busy={balance.busy}
        onApprove={balance.approve}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overscroll: { position: 'absolute', top: -600, left: 0, right: 0, height: 600 },
  hero: { borderBottomLeftRadius: 38, borderBottomRightRadius: 38, overflow: 'hidden', paddingBottom: 22 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: GUTTER },
  picture: { alignItems: 'center', paddingTop: 14, paddingBottom: 26 },
  balance: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: GUTTER, paddingBottom: 20, gap: 12 },
  controls: { flexDirection: 'row', gap: 8, paddingHorizontal: GUTTER - 6 },
  side: { width: 78, minHeight: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center', gap: 1 },
  scan: {
    flex: 1,
    minHeight: 78,
    borderRadius: 39,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  people: { paddingHorizontal: GUTTER - 6, gap: 4, paddingTop: 4 },
  person: { width: 80, alignItems: 'center', gap: 7, paddingVertical: 4 },
});
