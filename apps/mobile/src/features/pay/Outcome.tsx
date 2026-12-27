import { isInFlight, speakPaise } from '@rupeza/core';
import { useEffect } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import type { RootScreen } from '@/app/navigation';
import { describeOutcome } from '@/data/copy';
import { usePayees, usePayment } from '@/data/queries';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Hang } from '@/ui/Hang';
import { lineFor } from '@/ui/Line';
import { Money } from '@/ui/Money';
import { Stage } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';
import { Receipt, shareReceipt } from './Receipt';
import { useAuthorization } from './useAuthorization';

const UNSENT = {
  title: 'Not sent',
  body: 'You lost your connection before this left your phone. Nothing was taken.',
};

export function Outcome({ navigation, route }: RootScreen<'Outcome'>) {
  const { paymentId } = route.params;
  const theme = useTheme();
  const still = useReducedMotion();
  const { short } = useFrame();
  const { progress, send, check } = useAuthorization(paymentId);
  const intent = usePayment(paymentId).data;
  const payees = usePayees();
  const payment = progress.stage === 'known' ? progress.payment : intent;
  const payee = payees.data?.find((entry) => entry.vpa === payment?.counterparty.vpa);
  const sending = progress.stage === 'sending';
  const unsent = progress.stage === 'unsent';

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

  const status = payment?.status ?? 'CREATED';
  const words = unsent ? UNSENT : payment ? describeOutcome(payment) : { title: ' ', body: '' };
  const pending = progress.stage === 'known' && isInFlight(status);
  const failed = unsent || status === 'FAILED' || status === 'DECLINED';
  const paid = status === 'SUCCESS' && !sending && !unsent;
  const state = sending ? 'sending' : unsent ? 'failed' : lineFor(status);

  return (
    <Stage
      back="none"
      footer={
        sending ? null : (
          <>
            {pending ? (
              <Button label="Check again" onPress={() => void check(progress.payment)} loading={progress.checking} />
            ) : unsent ? (
              <Button label="Try again" onPress={() => void send()} />
            ) : failed && payment && payee ? (
              <Button
                label="Try again"
                onPress={() =>
                  // Back to the amount, for a new payment that needs its own approval.
                  navigation.replace('Amount', { payee, amount: payment.amount, note: payment.note })
                }
              />
            ) : paid ? (
              <Button label="Share receipt" onPress={() => shareReceipt(progress.payment)} />
            ) : null}
            <Button
              label="Done"
              kind={status === 'REVERSED' || (failed && !unsent && !payee) ? 'primary' : 'quiet'}
              onPress={done}
            />
          </>
        )
      }
    >
      <View
        accessible
        accessibilityLiveRegion="assertive"
        accessibilityLabel={
          sending
            ? `Sending ${payment ? speakPaise(payment.amount) : ''}`
            : `${words.title}. ${payment ? speakPaise(payment.amount) : ''}. ${words.body}`
        }
      >
        <Hang
          state={state}
          above={
            <Animated.View
              key={sending ? 'sending' : words.title}
              entering={still ? undefined : FadeIn.duration(sending ? 200 : 260).delay(sending ? 0 : 180)}
            >
              <Text
                variant="title"
                color={paid ? theme.positive : failed && !sending ? theme.negative : theme.ink}
                style={styles.title}
              >
                {sending ? 'Sending' : words.title}
              </Text>
            </Animated.View>
          }
        >
          {payment ? <Money amount={payment.amount} max={short ? 80 : 96} /> : null}
          {payment ? <Text variant="heading">{payment.counterparty.name}</Text> : null}
          {sending || paid ? null : <Text style={styles.body}>{words.body}</Text>}
          {progress.stage === 'known' && progress.checkFailed ? (
            <Text variant="strong" style={styles.body}>
              We couldn’t check just now. Try once you’re connected.
            </Text>
          ) : null}
        </Hang>
      </View>
      {!sending && payment ? (
        <Animated.View entering={still ? undefined : FadeIn.duration(260).delay(320)} style={styles.facts}>
          <Text variant="small" muted style={styles.test}>
            Test payment. No real money moved.
          </Text>
          {unsent ? null : <Receipt payment={payment} />}
          {pending || (failed && !unsent) || status === 'REVERSED' ? (
            <Row title="See details" chevron onPress={() => navigation.replace('Payment', { paymentId })} />
          ) : null}
        </Animated.View>
      ) : null}
    </Stage>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, lineHeight: 34 },
  body: { paddingTop: 6 },
  facts: { paddingTop: 4 },
  test: { paddingHorizontal: GUTTER, paddingBottom: 10 },
});
