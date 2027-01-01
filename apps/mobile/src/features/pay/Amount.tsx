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
import { noteFor } from '@/theme/notes';
import { OnNote, useTheme } from '@/theme/ThemeProvider';
import { GUTTER, RADIUS } from '@/theme/tokens';
import { Group, Monogram, Row, Verified } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { RosetteAhead } from '@/ui/Engraving';
import { Icon } from '@/ui/Icon';
import { Keypad, typeAmount } from '@/ui/Keypad';
import { Money } from '@/ui/Money';
import { Stage } from '@/ui/Page';
import { Press } from '@/ui/Press';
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

// Each of these reads the theme for itself, because it is inside the note and the screen is not.

function From({ name }: { name: string }) {
  const theme = useTheme();
  return (
    <>
      <Text variant="small" numberOfLines={1} maxFontSizeMultiplier={1.3} style={styles.shrink}>
        {t('From {account}', { account: name })}
      </Text>
      <Icon name="chevron" color={theme.ink} size={16} />
    </>
  );
}

function Aside({ trouble, words }: { trouble: string | null; words: string }) {
  const theme = useTheme();
  return (
    <View style={styles.aside} accessibilityRole={trouble ? 'alert' : undefined}>
      {trouble ? (
        <View style={styles.sign}>
          <Icon name="alert" color={theme.negative} size={19} />
        </View>
      ) : null}
      <Text variant="small" muted={!trouble} color={trouble ? theme.negative : undefined} style={styles.shrink}>
        {trouble ?? words}
      </Text>
    </View>
  );
}

function Usual({ amount }: { amount: Paise }) {
  const theme = useTheme();
  return (
    <View style={[styles.usual, { backgroundColor: theme.background, borderColor: theme.rule }]}>
      <Text variant="strong" maxFontSizeMultiplier={1.3} style={styles.usualText}>
        {formatPaise(amount)}
      </Text>
    </View>
  );
}

function NoteField({
  note,
  onChange,
  onWriting,
  widest,
}: {
  note: string;
  onChange: (text: string) => void;
  onWriting: (writing: boolean) => void;
  widest: number;
}) {
  const theme = useTheme();
  return (
    <>
      <View style={{ maxWidth: widest }}>
        {/* Never seen: it gives the field the exact width of what is written, so the pencil stays beside it. */}
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          aria-hidden
          style={styles.sizer}
        >
          {note || t('Add a note')}
        </Text>
        <TextInput
          value={note}
          onFocus={() => onWriting(true)}
          onBlur={() => onWriting(false)}
          onChangeText={onChange}
          placeholder={t('Add a note')}
          placeholderTextColor={theme.muted}
          accessibilityLabel={t('Note, optional')}
          selectionColor={theme.ink}
          maxFontSizeMultiplier={1.3}
          returnKeyType="done"
          style={[
            StyleSheet.absoluteFill,
            styles.note,
            styles.noRing,
            { color: theme.ink, fontFamily: fontFor(note || t('Add a note')) },
          ]}
        />
      </View>
      <Icon name="edit" color={theme.ink} size={19} />
    </>
  );
}

/** Everything about a payment on one screen, so approving it is the very next step. */
export function Amount({ navigation, route }: RootScreen<'Amount'>) {
  const { payee, amount: preset, note: presetNote } = route.params;
  const theme = useTheme();
  const { short, width, height } = useFrame();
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
    // A step up to a bigger note is felt as well as seen.
    const rupees = (parseRupees(next.replace(/\.$/, '')) ?? 0) as Paise;
    if ((noteFor(rupees)?.from ?? 0) > (noteFor(amount)?.from ?? 0) && amount > 0) haptic.tick();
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

  const from = account
    ? `${account.bankName} ${account.maskedNumber.slice(-4)}`
    : accounts.isError
      ? t('Accounts didn’t load. Try again')
      : t('Loading accounts');

  return (
    <>
      <OnNote amount={amount}>
        <Stage
          footer={
            <>
              {/* Fixed here, so no name or text size can push a key off the screen. */}
              {writing ? null : <Keypad compact={short} onKey={press} onClear={() => type('')} />}
              <Button
                label={ready ? t('Pay {amount}', { amount: formatPaise(amount) }) : t('Pay')}
                onPress={() => begin()}
                loading={start.isPending}
                disabled={!ready || !account || offline}
                hint={t('Opens approval. Nothing is sent until you approve.')}
              />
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
                <From name={from} />
              </Press>
            </>
          }
        >
          <View
            style={styles.payee}
            accessible
            accessibilityLabel={t('Paying {name}, bank-verified name, {vpa}', {
              name: payee.verifiedName,
              vpa: payee.vpa,
            })}
          >
            <Text
              variant="heading"
              numberOfLines={2}
              maxFontSizeMultiplier={1.4}
              style={[styles.name, (short || payee.verifiedName.length > 22) && styles.longName]}
            >
              {payee.verifiedName}
            </Text>
            <Verified />
          </View>

          <RosetteAhead />

          <View style={styles.middle}>
            <Animated.View style={shaking} accessibilityLiveRegion="polite">
              <Money
                amount={amount}
                text={display(typed)}
                max={short ? 66 : height < 800 ? 112 : 138}
                color={typed ? undefined : theme.muted}
              />
            </Animated.View>
            <Aside trouble={trouble} words={aside} />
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
                  >
                    {/* Each in its own colour, as it will turn the screen. */}
                    <OnNote amount={entry}>
                      <Usual amount={entry} />
                    </OnNote>
                  </Press>
                ))
              ) : (
                <NoteField
                  note={note}
                  onChange={(text) => setNote(text.slice(0, 80))}
                  onWriting={setWriting}
                  widest={width - GUTTER * 2 - 40}
                />
              )}
            </View>
          </View>
        </Stage>
      </OnNote>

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
        slide={amount}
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
  payee: { paddingHorizontal: GUTTER, paddingTop: 4, gap: 2 },
  name: { fontFamily: FONT.semibold, fontSize: 30, lineHeight: 35, letterSpacing: -0.7 },
  longName: { fontSize: 23, lineHeight: 28, letterSpacing: -0.4 },
  middle: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: GUTTER, paddingVertical: 4 },
  aside: { flexDirection: 'row', gap: 7, minHeight: 21 },
  sign: { flexShrink: 0, paddingTop: 1 },
  shrink: { flexShrink: 1 },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  usual: {
    minHeight: 44,
    marginTop: 8,
    borderWidth: 1,
    borderRadius: RADIUS.tile,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  usualText: { fontFamily: FONT.semibold },
  sizer: { opacity: 0, paddingRight: 10 },
  note: { padding: 0, fontFamily: FONT.regular, fontSize: 17.5 },
  noRing: Platform.select({ web: { outlineStyle: 'none' } as object, default: {} }),
  from: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 44,
    marginBottom: -8,
  },
  bleed: { marginHorizontal: -GUTTER },
});
