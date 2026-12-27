import { isInFlight, speakPaise, type PaymentStatus } from '@rupeza/core';
import { useEffect } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion, ZoomIn } from 'react-native-reanimated';
import type { RootScreen } from '@/app/navigation';
import { describeOutcome } from '@/data/copy';
import { usePayment } from '@/data/queries';
import { formatMoment } from '@/data/time';
import { useTheme } from '@/theme/ThemeProvider';
import { BRAND, GUTTER } from '@/theme/tokens';
import { Art, SpinningCoin } from '@/ui/Art';
import { Button } from '@/ui/Button';
import { Money } from '@/ui/Money';
import { Stage } from '@/ui/Page';
import { StatusBadge } from '@/ui/StatusCoin';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';
import { useAuthorization } from './useAuthorization';

export function Outcome({ navigation, route }: RootScreen<'Outcome'>) {
  const { paymentId } = route.params;
  const theme = useTheme();
  const still = useReducedMotion();
  const { width, height, short } = useFrame();
  const { progress, send, check } = useAuthorization(paymentId);
  const intent = usePayment(paymentId).data;
  const payment = progress.stage === 'known' ? progress.payment : intent;
  const sending = progress.stage === 'sending';

  const done = () => navigation.popToTop();
  useEffect(() => {
    if (Platform.OS === 'web') return;
    // Back must never return to a payment already approved, or leave while it is being sent.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!sending) navigation.popToTop();
      return true;
    });
    return () => subscription.remove();
  }, [navigation, sending]);

  const status: PaymentStatus = progress.stage === 'unsent' ? 'FAILED' : (payment?.status ?? 'CREATED');
  const words =
    progress.stage === 'unsent'
      ? { title: 'Not sent', body: 'You lost your connection before this left your phone. Nothing was taken.' }
      : payment
        ? describeOutcome(payment)
        : { title: '', body: '' };
  const pending = progress.stage === 'known' && isInFlight(progress.payment.status);
  const failed = status === 'FAILED' || status === 'DECLINED';
  const coin = short ? 118 : Math.min(196, height * 0.23);

  return (
    <Stage
      back="none"
      footer={
        sending ? null : (
          <>
            {pending ? (
              <Button label="Check again" onPress={() => void check(progress.payment)} loading={progress.checking} />
            ) : null}
            {progress.stage === 'unsent' ? <Button label="Try again" onPress={() => void send()} /> : null}
            {status === 'SUCCESS' || failed || status === 'REVERSED' ? (
              progress.stage === 'unsent' ? null : (
                <Button label="Done" onPress={done} />
              )
            ) : null}
            {progress.stage === 'unsent' || pending ? (
              <Button label="Go home" kind="quiet" onPress={done} />
            ) : (
              <Button label="See details" kind="quiet" onPress={() => navigation.replace('Payment', { paymentId })} />
            )}
          </>
        )
      }
    >
      <View style={[styles.scene, { minHeight: short ? 150 : 230 }]}>
        {status === 'SUCCESS' && !sending ? (
          <Animated.View
            entering={still ? undefined : FadeIn.duration(700)}
            style={[StyleSheet.absoluteFill, styles.center]}
          >
            <Art name="flow" style={{ width: width * 1.24, height: width * 0.8 }} />
          </Animated.View>
        ) : null}
        {sending ? (
          <SpinningCoin size={coin} />
        ) : (
          <Animated.View
            key={status}
            entering={still ? undefined : ZoomIn.springify().damping(16).stiffness(180).mass(1)}
          >
            <Art name={failed ? 'coinGrey' : 'coin'} style={{ width: coin, height: coin }} />
            <Animated.View
              entering={still ? undefined : ZoomIn.delay(220).springify().damping(13).stiffness(260).mass(1)}
              style={styles.badge}
            >
              <StatusBadge status={status} size={coin * 0.31} />
            </Animated.View>
          </Animated.View>
        )}
      </View>
      <Animated.View
        key={`${status}-${sending}`}
        entering={still ? undefined : FadeInDown.duration(260)}
        style={[styles.words, { minHeight: short ? 190 : 236 }]}
        accessible
        accessibilityLiveRegion="assertive"
        accessibilityLabel={
          sending
            ? `Sending ${payment ? speakPaise(payment.amount) : ''}`
            : `${words.title}. ${payment ? speakPaise(payment.amount) : ''}. ${words.body}`
        }
      >
        <Text variant="heading" align="center">
          {sending ? 'Sending' : words.title}
        </Text>
        {payment ? <Money amount={payment.amount} size={60} /> : <Text variant="poster"> </Text>}
        <Text muted align="center">
          {sending ? (payment ? `To ${payment.counterparty.name}` : ' ') : words.body}
        </Text>
        {!sending && payment && progress.stage === 'known' ? (
          <Text variant="small" muted align="center">
            {[formatMoment(payment.updatedAt), payment.bankReference].filter(Boolean).join('  ')}
          </Text>
        ) : null}
        {progress.stage === 'known' && progress.checkFailed ? (
          <Text variant="small" align="center">
            We couldn’t check just now. Try once you’re connected.
          </Text>
        ) : null}
        {sending ? null : (
          <View style={[styles.stamp, { backgroundColor: theme.sunken }]}>
            <View style={styles.dot} />
            <Text variant="small">Test payment. No real money moved.</Text>
          </View>
        )}
      </Animated.View>
    </Stage>
  );
}

const styles = StyleSheet.create({
  scene: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', right: -4, bottom: 0 },
  words: { alignItems: 'center', paddingHorizontal: GUTTER, gap: 4, paddingTop: 8, paddingBottom: 16 },
  stamp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 20,
    minHeight: 38,
    paddingHorizontal: 16,
    paddingVertical: 7,
    marginTop: 14,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: BRAND.marigold },
});
