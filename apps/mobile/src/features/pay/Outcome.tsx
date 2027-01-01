import { isInFlight } from '@rupeza/core';
import { useEffect } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import type { RootScreen } from '@/app/navigation';
import { describeError, describeOutcome } from '@/data/copy';
import { usePayees, usePayment } from '@/data/queries';
import { OnNote, useTheme } from '@/theme/ThemeProvider';
import { GUTTER, RADIUS } from '@/theme/tokens';
import { Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { CLEAR, Rosette } from '@/ui/Engraving';
import { Icon, type IconName } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { Stage } from '@/ui/Page';
import { Press } from '@/ui/Press';
import { sealFor, type SealState } from '@/ui/Seal';
import { FONT, Text } from '@/ui/Text';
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

const ICONS: Partial<Record<SealState, IconName>> = { waiting: 'activity', failed: 'alert' };

export function Outcome({ navigation, route }: RootScreen<'Outcome'>) {
  const { paymentId } = route.params;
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
  const size = Math.min(width * 1.06, height * (short ? 0.4 : 0.42));
  const word = sending ? t('Sending') : unsent ? t('Not sent') : t(SHORT[state]);

  // A payment that took nothing, or was handed back, is no longer a note.
  const printed = state === 'sending' || state === 'waiting' || state === 'paid';

  return (
    <OnNote amount={printed ? (payment?.amount ?? 0) : 0}>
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
              ) : null}
              <View style={styles.actions}>
                <Button
                  label={t('Done')}
                  kind={paid || status === 'REVERSED' || limit || (failed && !unsent && !payee) ? 'primary' : 'quiet'}
                  onPress={done}
                  style={styles.fill}
                />
                {paid ? <ShareButton onPress={() => shareReceipt(progress.payment)} /> : null}
              </View>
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
          <View style={styles.rosette}>
            <Rosette size={size} state={state}>
              <Animated.View
                key={word}
                entering={still ? undefined : FadeIn.duration(sending ? 200 : 260).delay(sending ? 0 : 180)}
              >
                <Word text={word} state={state} />
              </Animated.View>
              {payment ? <Money amount={payment.amount} max={size * 0.2} within={size * CLEAR} align="center" /> : null}
            </Rosette>
          </View>
          <View style={styles.words}>
            {payment ? (
              <Text variant="heading" maxFontSizeMultiplier={1.4} style={styles.name}>
                {payment.counterparty.name}
              </Text>
            ) : null}
            {sending || paid ? null : (
              <>
                {words.title === word ? null : <Text variant="strong">{words.title}</Text>}
                <Text>{words.body}</Text>
              </>
            )}
            {progress.stage === 'known' && progress.checkFailed ? (
              <Text variant="strong">{t('We couldn’t check just now. Try once you’re connected.')}</Text>
            ) : null}
            {sending ? null : (
              <Text variant="small" muted>
                {t('Test payment. No real money moved.')}
              </Text>
            )}
          </View>
        </View>
        {!sending && payment ? (
          <Animated.View entering={still ? undefined : FadeIn.duration(260).delay(320)} style={styles.facts}>
            {unsent ? null : (
              <Receipt payment={payment} bare>
                {paid ? null : (
                  <Row title={t('See details')} chevron onPress={() => navigation.replace('Payment', { paymentId })} />
                )}
              </Receipt>
            )}
          </Animated.View>
        ) : null}
      </Stage>
    </OnNote>
  );
}

/** The result, in a word and a shape, so it never rests on colour. */
function Word({ text, state }: { text: string; state: SealState }) {
  const theme = useTheme();
  const color = state === 'paid' ? theme.positive : state === 'failed' ? theme.negative : theme.ink;
  const icon = ICONS[state];
  return (
    <View style={styles.word}>
      {state === 'paid' ? <Icon name="done" filled color={color} size={22} /> : null}
      {icon ? <Icon name={icon} color={color} size={21} /> : null}
      <Text variant="strong" maxFontSizeMultiplier={1.15} color={color} style={styles.wordText}>
        {text}
      </Text>
    </View>
  );
}

function ShareButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <Press onPress={onPress} accessibilityLabel={t('Share receipt')} style={[styles.share, { borderColor: theme.ink }]}>
      <Icon name="share" color={theme.ink} size={25} />
    </Press>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  actions: { flexDirection: 'row', gap: 10 },
  share: {
    width: 60,
    minHeight: 60,
    borderWidth: 1.5,
    borderRadius: RADIUS.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rosette: { alignItems: 'center', marginHorizontal: -20 },
  // The ring is round, so there is more room above the amount than beside it.
  word: { flexDirection: 'row', alignItems: 'center', gap: 5, marginHorizontal: -18 },
  wordText: { fontFamily: FONT.semibold },
  words: { gap: 3, paddingHorizontal: GUTTER, paddingTop: 10 },
  name: { fontFamily: FONT.semibold, fontSize: 27, lineHeight: 32, letterSpacing: -0.6 },
  facts: { paddingTop: 12 },
});
