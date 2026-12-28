import {
  formatPaise,
  groupIndian,
  limitReached,
  MAX_PAYMENT,
  MIN_PAYMENT,
  parseRupees,
  toUpiAmount,
  toUpiError,
  type LinkedAccount,
  type Paise,
} from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import type { RootScreen } from '@/app/navigation';
import { describeError, describeLimit } from '@/data/copy';
import { secondLook, usePast, usualAmounts } from '@/data/habits';
import { haptic } from '@/data/haptics';
import { useIsOffline } from '@/data/network';
import { queryClient, useAccounts, useAllowance } from '@/data/queries';
import { formatDay } from '@/data/time';
import { getProvider } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, RADIUS } from '@/theme/tokens';
import { Group, Monogram, Row, Verified } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Keypad, typeAmount } from '@/ui/Keypad';
import { Money } from '@/ui/Money';
import { Stage } from '@/ui/Page';
import { Press } from '@/ui/Press';
import { Avatar, SealAhead } from '@/ui/Seal';
import { Confirm, Sheet } from '@/ui/Sheet';
import { FONT, fontFor, Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';
import { ApprovalSheet } from './ApprovalSheet';
import { speak, spell, t } from '@/i18n';

/** Groups the rupees while leaving a half-typed "12." or "12.5" as it was typed. */
function display(typed: string): string {
  const [whole = '0', fraction] = (typed || '0').split('.');
  return `₹${groupIndian(whole)}${fraction === undefined ? '' : `.${fraction}`}`;
}

const typedFrom = (amount: Paise) => toUpiAmount(amount).replace(/\.00$/, '');

/** Everything about a payment on one screen, so approving it is the very next step. */
export function Amount({ navigation, route }: RootScreen<'Amount'>) {
  const { payee, amount: preset, note: presetNote } = route.params;
  const theme = useTheme();
  const { short, width } = useFrame();
  const still = useReducedMotion();
  const offline = useIsOffline();
  const accounts = useAccounts();
  const [typed, setTyped] = useState(preset ? typedFrom(preset) : '');
  const [note, setNote] = useState(presetNote ?? '');
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const shake = useSharedValue(0);
  const shaking = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }] }));

  const amount = (parseRupees(typed.replace(/\.$/, '')) ?? 0) as Paise;
  const tooMuch = amount > MAX_PAYMENT;
  const allowance = useAllowance();
  // Without an answer nothing is claimed: the payment itself is still checked when it is made.
  const limit = allowance.data && !tooMuch ? describeLimit(allowance.data, amount) : null;
  const ready = amount >= MIN_PAYMENT && !tooMuch && !limit;
  const account = accounts.data?.find((entry) => (chosenId ? entry.id === chosenId : entry.isDefault));

  const past = usePast(payee.vpa);
  // Never offers an amount that would only be refused.
  const usual = past
    ? usualAmounts(past).filter((entry) => !allowance.data || !limitReached(allowance.data, entry))
    : [];

  const latest = past?.[0];
  const look = past && ready ? secondLook(amount, past) : null;

  // One key for each thing someone means to pay: the same through every retry, new once any part changes.
  const intent = useRef({ of: '', key: '' });
  const start = useMutation({
    mutationFn: ({ from, allowDuplicate }: { from: LinkedAccount; allowDuplicate: boolean }) => {
      const words = note.trim() || undefined;
      const of = JSON.stringify([amount, words, from.id]);
      if (intent.current.of !== of) intent.current = { of, key: Crypto.randomUUID() };
      return getProvider().initiatePayment({
        idempotencyKey: intent.current.key,
        payeeVpa: payee.vpa,
        amount,
        note: words,
        accountId: from.id,
        allowDuplicate,
      });
    },
    onSuccess: (payment) => {
      // Ready before the next screen asks, so it opens with the amount already on it.
      queryClient.setQueryData(['payment', payment.id], payment);
      setPaymentId(payment.id);
    },
    onError: () => {
      haptic.warning();
      void allowance.refetch();
    },
  });
  const duplicate = start.error !== null && toUpiError(start.error).code === 'DUPLICATE_SUSPECTED';
  const failure = start.error && !duplicate ? describeError(start.error) : null;
  const begin = (allowDuplicate = false) => account && start.mutate({ from: account, allowDuplicate });

  const type = (next: string) => {
    setTyped(next);
    if (start.error) start.reset();
  };
  const press = (key: Parameters<typeof typeAmount>[1]) => {
    const next = typeAmount(typed, key);
    if (next === typed && key !== 'back') {
      haptic.warning();
      if (!still)
        shake.set(
          withSequence(
            withTiming(-7, { duration: 45 }),
            withTiming(7, { duration: 70 }),
            withTiming(0, { duration: 60 }),
          ),
        );
    }
    type(next);
  };

  const trouble = tooMuch
    ? t('One payment can be at most {amount}', { amount: formatPaise(MAX_PAYMENT) })
    : (limit ?? (failure ? `${failure.title}. ${failure.body}` : null));
  const aside =
    amount >= 1_000_00
      ? spell(amount)
      : !typed && latest
        ? t('Last paid: {amount}, {day}', { amount: formatPaise(latest.amount), day: formatDay(latest.createdAt) })
        : ' ';

  return (
    <>
      <Stage
        footer={
          <>
            <Press
              give={0.985}
              onPress={() => (accounts.data ? setChoosing(true) : void accounts.refetch())}
              accessibilityLabel={
                account
                  ? t('Paying from {bank}, ending {digits}. Change', {
                      bank: account.bankName,
                      digits: account.maskedNumber.slice(-4),
                    })
                  : t('Choose an account')
              }
              style={styles.from}
            >
              <Icon name="accounts" color={theme.muted} size={21} />
              <Text numberOfLines={1} style={styles.fill} maxFontSizeMultiplier={1.3}>
                {account
                  ? `${account.bankName} ${account.maskedNumber.slice(-4)}`
                  : accounts.isError
                    ? t('Accounts didn’t load. Try again')
                    : t('Loading accounts')}
              </Text>
              <Icon name="chevron" color={theme.muted} size={19} />
            </Press>
            {/* Fixed here, so no name or text size can push a key off the screen. */}
            {writing ? null : <Keypad compact={short} onKey={press} onClear={() => type('')} />}
            <Button
              label={ready ? t('Pay {amount}', { amount: formatPaise(amount) }) : t('Pay')}
              onPress={() => begin()}
              loading={start.isPending}
              disabled={!ready || !account || offline}
              hint={t('Opens approval. Nothing is sent until you approve.')}
            />
          </>
        }
      >
        <View
          style={[styles.payee, short && styles.beside]}
          accessible
          accessibilityLabel={t('Paying {name}, bank-verified name, {vpa}', {
            name: payee.verifiedName,
            vpa: payee.vpa,
          })}
        >
          <Avatar id={payee.vpa} name={payee.verifiedName} size={short ? 52 : 74} />
          <View style={short && styles.shrink}>
            <Text
              variant={short && payee.verifiedName.length > 22 ? 'strong' : 'heading'}
              align={short ? 'left' : 'center'}
              numberOfLines={2}
              maxFontSizeMultiplier={1.4}
              style={!short && styles.name}
            >
              {payee.verifiedName}
            </Text>
            <Verified align={short ? 'left' : 'center'} />
          </View>
        </View>

        <SealAhead id={payee.vpa} />

        <View style={styles.middle}>
          <Animated.View style={shaking} accessibilityLiveRegion="polite">
            <Money
              amount={amount}
              text={display(typed)}
              max={short ? 58 : 96}
              align="center"
              color={typed ? theme.ink : theme.muted}
            />
          </Animated.View>
          <Text
            variant="small"
            align="center"
            color={trouble ? theme.negative : theme.muted}
            numberOfLines={trouble ? 3 : 2}
            accessibilityRole={trouble ? 'alert' : 'text'}
          >
            {trouble ?? aside}
          </Text>
          {/* The note takes this place once typing starts, so nothing below it moves. */}
          <View style={styles.chips}>
            {!typed && usual.length > 0 ? (
              usual.map((entry) => (
                <Press
                  key={entry}
                  quiet
                  accessibilityLabel={t('Use {amount}, as before', { amount: speak(entry) })}
                  onPress={() => {
                    haptic.tap();
                    type(typedFrom(entry));
                  }}
                  style={[styles.chip, { backgroundColor: theme.surface, borderColor: theme.rule }]}
                >
                  <Text variant="strong" figures maxFontSizeMultiplier={1.3}>
                    {formatPaise(entry)}
                  </Text>
                </Press>
              ))
            ) : (
              <View style={[styles.chip, { backgroundColor: theme.surface, borderColor: theme.rule }]}>
                <TextInput
                  value={note}
                  onFocus={() => setWriting(true)}
                  onBlur={() => setWriting(false)}
                  onChangeText={(text) => setNote(text.slice(0, 80))}
                  placeholder={t('Add a note')}
                  placeholderTextColor={theme.muted}
                  accessibilityLabel={t('Note, optional')}
                  selectionColor={theme.ink}
                  maxFontSizeMultiplier={1.3}
                  returnKeyType="done"
                  style={[
                    styles.note,
                    styles.noRing,
                    // Grows with what is written, up to the width of the screen.
                    { color: theme.ink, fontFamily: fontFor(note || t('Add a note')) },
                    { width: Math.min(width - 110, Math.max(84, note.length * 8.4 + 14)) },
                  ]}
                />
                <Icon name="edit" color={theme.muted} size={18} />
              </View>
            )}
          </View>
        </View>
      </Stage>

      <Sheet visible={choosing} onClose={() => setChoosing(false)} title={t('Pay from')}>
        <View style={styles.bleed}>
          <Group>
            {accounts.data?.map((entry) => (
              <Row
                key={entry.id}
                leading={<Monogram text={entry.bankShort} />}
                title={entry.bankName}
                detail={entry.isDefault ? t('{account}, default', { account: entry.maskedNumber }) : entry.maskedNumber}
                selected={entry.id === account?.id}
                trailing={entry.id === account?.id ? <Icon name="check" color={theme.ink} /> : null}
                onPress={() => {
                  setChosenId(entry.id);
                  setChoosing(false);
                }}
              />
            ))}
          </Group>
        </View>
      </Sheet>
      <Confirm
        visible={duplicate}
        onClose={() => start.reset()}
        title={t('Pay {name} again?', { name: payee.verifiedName })}
        body={t('You sent them {amount} less than two minutes ago. Only pay if you mean to send it twice.', {
          amount: formatPaise(amount),
        })}
        action={t('Pay {amount} again', { amount: formatPaise(amount) })}
        onConfirm={() => begin(true)}
        loading={start.isPending}
        cancel={t('Don’t pay')}
      />
      <ApprovalSheet
        visible={paymentId !== null}
        onClose={() => setPaymentId(null)}
        title={t('{amount} to {name}', { amount: formatPaise(amount), name: payee.verifiedName })}
        summary={
          <>
            <Text muted>{payee.vpa}</Text>
            {look ? <Text variant="strong">{look}</Text> : null}
          </>
        }
        approveLabel={t('Approve {amount}', { amount: formatPaise(amount) })}
        slide
        busy={false}
        onApprove={() => {
          if (!paymentId) return;
          setPaymentId(null);
          // Drops this screen, so Back can't reopen a payment already approved.
          navigation.reset({ index: 1, routes: [{ name: 'Tabs' }, { name: 'Outcome', params: { paymentId } }] });
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  payee: { alignItems: 'center', paddingHorizontal: GUTTER },
  // Side by side on a small phone, which leaves room for the note.
  beside: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  shrink: { flexShrink: 1 },
  name: { paddingTop: 7 },
  middle: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: GUTTER, paddingVertical: 6 },
  chips: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingTop: 10 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADIUS.control,
    paddingHorizontal: 15,
  },
  note: { height: 42, padding: 0, fontFamily: FONT.regular, fontSize: 16.5 },
  noRing: Platform.select({ web: { outlineStyle: 'none' } as object, default: {} }),
  from: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 6 },
  bleed: { marginHorizontal: -GUTTER },
});
