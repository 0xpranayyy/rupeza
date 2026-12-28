import { isInFlight } from '@rupeza/core';
import { useEffect } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import type { RootScreen } from '@/app/navigation';
import { describeError, describeOutcome } from '@/data/copy';
import { usePayees, usePayment } from '@/data/queries';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { Stage } from '@/ui/Page';
import { CLEAR, Seal, sealFor } from '@/ui/Seal';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';
import { Receipt, shareReceipt } from './Receipt';
import { useAuthorization } from './useAuthorization';
import { msg, speak, t } from '@/i18n';

const UNSENT = {
  title: msg('Not sent'),
  body: msg('You lost your connection before this left your phone. Nothing was taken.'),
};

/** Short enough for the middle of the seal. The full words are underneath. */
const SHORT = {
  sending: msg('Sending'),
  waiting: msg('Checking'),
  paid: msg('Paid'),
  failed: msg('Not paid'),
  returned: msg('Returned'),
};

export function Outcome({ navigation, route }: RootScreen<'Outcome'>) {
  const { paymentId } = route.params;
  const theme = useTheme();
  const still = useReducedMotion();
  const { width, height, short } = useFrame();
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
  const limit = progress.stage === 'unsent' ? progress.limit : undefined;
  const words = limit
    ? describeError(limit)
    : unsent
      ? { title: t(UNSENT.title), body: t(UNSENT.body) }
      : payment
        ? describeOutcome(payment)
        : { title: ' ', body: '' };
  const pending = progress.stage === 'known' && isInFlight(status);
  const failed = unsent || status === 'FAILED' || status === 'DECLINED';
  const paid = status === 'SUCCESS' && !sending && !unsent;
  const state = sending ? 'sending' : unsent ? 'failed' : sealFor(status);
  const size = Math.min(width - 24, height * (short ? 0.37 : 0.43), 372);
  const word = sending ? t('Sending') : unsent ? t('Not sent') : t(SHORT[state]);

  return (
    <Stage
      back="none"
      footer={
        sending ? null : (
          <>
            {pending ? (
              <Button
                label={t('Check again')}
                onPress={() => void check(progress.payment)}
                loading={progress.checking}
              />
            ) : limit ? null : unsent ? (
              <Button label={t('Try again')} onPress={() => void send()} />
            ) : failed && payment && payee ? (
              <Button
                label={t('Try again')}
                onPress={() =>
                  // Back to the amount, for a new payment that needs its own approval.
                  navigation.replace('Amount', { payee, amount: payment.amount, note: payment.note })
                }
              />
            ) : paid ? (
              <Button label={t('Share receipt')} onPress={() => shareReceipt(progress.payment)} />
            ) : null}
            <Button
              label={t('Done')}
              kind={status === 'REVERSED' || limit || (failed && !unsent && !payee) ? 'primary' : 'quiet'}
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
            ? t('Sending {amount}', { amount: payment ? speak(payment.amount) : '' })
            : `${words.title}. ${payment ? speak(payment.amount) : ''}. ${words.body}`
        }
      >
        <Seal id={payment?.counterparty.vpa ?? paymentId} size={size} state={state}>
          <Animated.View
            key={word}
            entering={still ? undefined : FadeIn.duration(sending ? 200 : 260).delay(sending ? 0 : 180)}
            style={styles.word}
          >
            {paid ? <Icon name="verified" filled color={theme.positive} size={20} /> : null}
            <Text
              variant="strong"
              maxFontSizeMultiplier={1.15}
              color={paid ? theme.positive : failed && !sending ? theme.negative : theme.ink}
            >
              {word}
            </Text>
          </Animated.View>
          {payment ? <Money amount={payment.amount} max={size * 0.165} within={size * CLEAR} align="center" /> : null}
        </Seal>
        <View style={styles.words}>
          {payment ? (
            <Text variant="heading" align="center">
              {payment.counterparty.name}
            </Text>
          ) : null}
          {sending || paid ? null : (
            <>
              {words.title === word ? null : (
                <Text variant="strong" align="center">
                  {words.title}
                </Text>
              )}
              <Text align="center" muted={!pending}>
                {words.body}
              </Text>
            </>
          )}
          {progress.stage === 'known' && progress.checkFailed ? (
            <Text variant="strong" align="center">
              {t('We couldn’t check just now. Try once you’re connected.')}
            </Text>
          ) : null}
          {sending ? null : (
            <Text variant="small" muted align="center">
              {t('Test payment. No real money moved.')}
            </Text>
          )}
        </View>
      </View>
      {!sending && payment ? (
        <Animated.View entering={still ? undefined : FadeIn.duration(260).delay(320)} style={styles.facts}>
          {unsent ? null : (
            <Receipt payment={payment}>
              {paid ? null : (
                <Row title={t('See details')} chevron onPress={() => navigation.replace('Payment', { paymentId })} />
              )}
            </Receipt>
          )}
        </Animated.View>
      ) : null}
    </Stage>
  );
}

const styles = StyleSheet.create({
  word: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  words: { gap: 3, paddingHorizontal: GUTTER + 8, paddingTop: 4 },
  facts: { paddingTop: 14 },
});
