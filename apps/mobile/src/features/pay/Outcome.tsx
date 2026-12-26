import { formatPaise, speakPaise, type PaymentStatus } from '@rupeza/core';
import { useEffect } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion, ZoomIn } from 'react-native-reanimated';
import type { RootScreen } from '@/app/navigation';
import type { PictureName } from '@/art/Scenes';
import { describeOutcome } from '@/data/copy';
import { usePayment } from '@/data/queries';
import { formatMoment } from '@/data/time';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, BRAND, STATUS_TONE } from '@/theme/tokens';
import { Artwork } from '@/ui/Artwork';
import { Button } from '@/ui/Button';
import { Stage } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { Turning } from '@/ui/Turning';
import { useFrame } from '@/ui/useFrame';
import { useAuthorization } from './useAuthorization';

export const STATUS_PICTURE: Record<PaymentStatus, PictureName> = {
  CREATED: 'waiting',
  PENDING: 'waiting',
  SUCCESS: 'paid',
  FAILED: 'unplugged',
  DECLINED: 'unplugged',
  REVERSED: 'returned',
};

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
  const pending = progress.stage === 'known' && progress.payment.status === 'PENDING';
  const failed = status === 'FAILED' || status === 'DECLINED';
  const amount = payment ? formatPaise(payment.amount) : '';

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
      {sending ? (
        <View style={styles.sending}>
          <Turning size={short ? 132 : 156} />
        </View>
      ) : (
        <Animated.View
          key={status}
          entering={still ? undefined : ZoomIn.springify().damping(20).stiffness(190).mass(1)}
          style={styles.picture}
        >
          <Artwork
            picture={progress.stage === 'unsent' ? 'unplugged' : STATUS_PICTURE[status]}
            tone={STATUS_TONE[status]}
            width={Math.min(width - 96, height * 0.34)}
            style={styles.fill}
          />
        </Animated.View>
      )}
      <Animated.View
        key={`${status}-${sending}`}
        entering={still ? undefined : FadeInDown.duration(260)}
        style={[styles.words, sending && styles.waiting]}
        accessible
        accessibilityLiveRegion="assertive"
        accessibilityLabel={
          sending
            ? `Sending ${payment ? speakPaise(payment.amount) : ''}`
            : `${words.title}. ${payment ? speakPaise(payment.amount) : ''}. ${words.body}`
        }
      >
        <Text muted align="center">
          {sending ? 'Sending' : words.title}
        </Text>
        <Text variant="poster" align="center" figures numberOfLines={1} adjustsFontSizeToFit>
          {amount || ' '}
        </Text>
        <Text align="center">{sending ? (payment ? `To ${payment.counterparty.name}` : ' ') : words.body}</Text>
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
  fill: { flex: 1 },
  picture: { flexGrow: 1, minHeight: 190, marginHorizontal: GUTTER, marginTop: 6 },
  sending: { flexGrow: 1, minHeight: 210, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 36 },
  waiting: { flexGrow: 1 },
  words: { alignItems: 'center', paddingHorizontal: GUTTER, gap: 3, paddingTop: 22, paddingBottom: 16 },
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
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: BRAND.marigold },
});
