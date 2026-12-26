import { formatPaise, speakPaise, type PaymentStatus } from '@rupeza/core';
import { useEffect } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import type { RootScreen } from '@/app/navigation';
import { Picture, type PictureName } from '@/art/Scenes';
import { describeOutcome } from '@/data/copy';
import { usePayment } from '@/data/queries';
import { formatMoment } from '@/data/time';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, STATUS_TONE, toneForVpa } from '@/theme/tokens';
import { Mark } from '@/ui/Brand';
import { Button } from '@/ui/Button';
import { SceneBackdrop, ScenePage } from '@/ui/Page';
import { Text } from '@/ui/Text';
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

function InMotion({ color }: { color: string }) {
  const still = useReducedMotion();
  const phase = useSharedValue(0);
  useEffect(() => {
    if (!still) phase.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [phase, still]);
  const mark = useAnimatedStyle(() => ({ transform: [{ translateX: -20 + phase.value * 40 }] }));
  return (
    <Animated.View style={mark}>
      <Mark size={132} color={color} />
    </Animated.View>
  );
}

export function Outcome({ navigation, route }: RootScreen<'Outcome'>) {
  const { paymentId } = route.params;
  const theme = useTheme();
  const still = useReducedMotion();
  const { width, short } = useFrame();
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
  const tone = sending ? (payment ? toneForVpa(payment.counterparty.vpa) : 'vermilion') : STATUS_TONE[status];
  const scene = theme.scenes[tone];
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
    <ScenePage
      scene={scene}
      back="none"
      backdrop={
        <Animated.View key={tone} entering={still ? undefined : FadeIn.duration(360)} style={StyleSheet.absoluteFill}>
          <SceneBackdrop scene={scene} ribbons="tonal" stops={short ? [0, 0.26, 0.42, 1] : [0, 0.36, 0.54, 1]} />
        </Animated.View>
      }
      footer={
        sending ? null : (
          <>
            {pending ? (
              <Button
                label="Check again"
                scene={scene}
                onPress={() => void check(progress.payment)}
                loading={progress.checking}
              />
            ) : null}
            {progress.stage === 'unsent' ? (
              <Button label="Try again" scene={scene} onPress={() => void send()} />
            ) : null}
            {status === 'SUCCESS' || failed || status === 'REVERSED' ? (
              progress.stage === 'unsent' ? null : (
                <Button label="Done" scene={scene} onPress={done} />
              )
            ) : null}
            {progress.stage === 'unsent' || pending ? (
              <Button label="Go home" scene={scene} kind="quiet" onPress={done} />
            ) : (
              <Button
                label="See details"
                scene={scene}
                kind="quiet"
                onPress={() => navigation.replace('Payment', { paymentId })}
              />
            )}
          </>
        )
      }
    >
      <View style={styles.picture}>
        {sending ? (
          <InMotion color={scene.onWash} />
        ) : (
          <Animated.View
            key={status}
            entering={still ? undefined : ZoomIn.springify().damping(16).stiffness(190).mass(1)}
          >
            <Picture
              name={progress.stage === 'unsent' ? 'unplugged' : STATUS_PICTURE[status]}
              width={short ? width * 0.74 : width - 36}
            />
          </Animated.View>
        )}
      </View>
      <Animated.View
        key={`${status}-${sending}`}
        entering={still ? undefined : FadeInDown.duration(260)}
        style={[styles.words, sending && styles.sending]}
        accessible
        accessibilityLiveRegion="assertive"
        accessibilityLabel={
          sending
            ? `Sending ${payment ? speakPaise(payment.amount) : ''}`
            : `${words.title}. ${payment ? speakPaise(payment.amount) : ''}. ${words.body}`
        }
      >
        <Text variant="heading" color={scene.bright}>
          {sending ? 'Sending' : words.title}
        </Text>
        <Text variant="poster" color={scene.onDeep} figures>
          {amount || ' '}
        </Text>
        <Text color={scene.onDeep}>{sending ? (payment ? `To ${payment.counterparty.name}` : ' ') : words.body}</Text>
        {!sending && payment && progress.stage === 'known' ? (
          <Text variant="small" color={scene.bright}>
            {[formatMoment(payment.updatedAt), payment.bankReference].filter(Boolean).join('  ')}
          </Text>
        ) : null}
        {progress.stage === 'known' && progress.checkFailed ? (
          <Text variant="small" color={scene.onDeep}>
            We couldn’t check just now. Try once you’re connected.
          </Text>
        ) : null}
        {sending ? null : (
          <View style={[styles.stamp, { borderColor: scene.bright }]}>
            <Text variant="small" color={scene.bright}>
              Test payment. No real money moved.
            </Text>
          </View>
        )}
      </Animated.View>
    </ScenePage>
  );
}

const styles = StyleSheet.create({
  picture: { flexGrow: 1, minHeight: 210, alignItems: 'center', justifyContent: 'center' },
  words: { paddingHorizontal: GUTTER, gap: 5, paddingBottom: 14 },
  sending: { paddingBottom: 196 },
  stamp: {
    alignSelf: 'flex-start',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 6,
    marginTop: 10,
  },
});
