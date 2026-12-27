import {
  formatPaise,
  groupIndian,
  MAX_PAYMENT,
  MIN_PAYMENT,
  parseRupees,
  speakPaise,
  spellPaise,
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
import { describeError } from '@/data/copy';
import { secondLook, usePast, usualAmounts } from '@/data/habits';
import { haptic } from '@/data/haptics';
import { useIsOffline } from '@/data/network';
import { queryClient, useAccounts } from '@/data/queries';
import { formatDay } from '@/data/time';
import { getProvider } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, RADIUS } from '@/theme/tokens';
import { Group, Monogram, Row, Verified } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Hang } from '@/ui/Hang';
import { Icon } from '@/ui/Icon';
import { Keypad, typeAmount } from '@/ui/Keypad';
import { Money } from '@/ui/Money';
import { Stage } from '@/ui/Page';
import { Press } from '@/ui/Press';
import { Confirm, Sheet } from '@/ui/Sheet';
import { FONT, Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';
import { ApprovalSheet } from './ApprovalSheet';

/** Groups the rupees while leaving a half-typed "12." or "12.5" as it was typed. */
function display(typed: string): string {
  const [whole = '0', fraction] = (typed || '0').split('.');
  return `₹${groupIndian(whole)}${fraction === undefined ? '' : `.${fraction}`}`;
}

const typedFrom = (amount: Paise) => toUpiAmount(amount).replace(/\.00$/, '');
const lower = (day: string) => (day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : `on ${day}`);

/** Everything about a payment on one screen, so approving it is the very next step. */
export function Amount({ navigation, route }: RootScreen<'Amount'>) {
  const { payee, amount: preset, note: presetNote } = route.params;
  const theme = useTheme();
  const { short } = useFrame();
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
  const ready = amount >= MIN_PAYMENT && !tooMuch;
  const account = accounts.data?.find((entry) => (chosenId ? entry.id === chosenId : entry.isDefault));

  const past = usePast(payee.vpa);
  const usual = past ? usualAmounts(past) : [];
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
    onError: haptic.warning,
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
    ? `One payment can be at most ${formatPaise(MAX_PAYMENT)}`
    : failure
      ? `${failure.title}. ${failure.body}`
      : null;
  const aside =
    amount >= 1_000_00
      ? spellPaise(amount)
      : !typed && latest
        ? `Last time you paid ${formatPaise(latest.amount)}, ${lower(formatDay(latest.createdAt))}`
        : ' ';

  return (
    <>
      <Stage
        footer={
          <>
            {/* Fixed here, so no name or text size can push a key off the screen. */}
            {writing ? null : <Keypad compact={short} onKey={press} onClear={() => type('')} />}
            <Button
              label={ready ? `Pay ${formatPaise(amount)}` : 'Pay'}
              onPress={() => begin()}
              loading={start.isPending}
              disabled={!ready || !account || offline}
              hint="Opens approval. Nothing is sent until you approve."
            />
          </>
        }
      >
        <Hang
          state="start"
          above={
            <View style={styles.ends}>
              <Text variant="small" muted maxFontSizeMultiplier={1.3}>
                You
              </Text>
              <View
                style={styles.payee}
                accessible
                accessibilityLabel={`Paying ${payee.verifiedName}, bank-verified name, ${payee.vpa}`}
              >
                <Text variant="strong" align="right" numberOfLines={2} maxFontSizeMultiplier={1.4} style={styles.name}>
                  {payee.verifiedName}
                </Text>
                <Verified align="right" />
              </View>
            </View>
          }
        >
          <Animated.View style={shaking} accessibilityLiveRegion="polite">
            <Money
              amount={amount}
              text={display(typed)}
              max={short ? 68 : 92}
              color={typed ? theme.ink : theme.muted}
            />
          </Animated.View>
          <Text
            variant="small"
            color={trouble ? theme.negative : theme.muted}
            numberOfLines={trouble ? 3 : 2}
            accessibilityRole={trouble ? 'alert' : 'text'}
            style={short ? styles.asideShort : styles.aside}
          >
            {trouble ?? aside}
          </Text>
        </Hang>

        <View style={styles.fields}>
          {/* The note takes this place once typing starts, so the keys below never move. */}
          {!typed && usual.length > 0 ? (
            <View style={styles.usual}>
              {usual.map((entry) => (
                <Press
                  key={entry}
                  quiet
                  accessibilityLabel={`Use ${speakPaise(entry)}, as before`}
                  onPress={() => {
                    haptic.tap();
                    type(typedFrom(entry));
                  }}
                  style={[styles.chip, { backgroundColor: theme.soft }]}
                >
                  <Text variant="strong" figures maxFontSizeMultiplier={1.3}>
                    {formatPaise(entry)}
                  </Text>
                </Press>
              ))}
            </View>
          ) : (
            <View style={styles.field}>
              <TextInput
                value={note}
                onFocus={() => setWriting(true)}
                onBlur={() => setWriting(false)}
                onChangeText={(text) => setNote(text.slice(0, 80))}
                placeholder="Add a note"
                placeholderTextColor={theme.muted}
                accessibilityLabel="Note, optional"
                selectionColor={theme.ink}
                maxFontSizeMultiplier={1.4}
                returnKeyType="done"
                style={[styles.note, styles.noRing, { color: theme.ink }]}
              />
              <Icon name="edit" color={theme.muted} size={20} />
            </View>
          )}
          <View style={[styles.hairline, { backgroundColor: theme.rule }]} />
          <Press
            give={0.985}
            onPress={() => (accounts.data ? setChoosing(true) : void accounts.refetch())}
            accessibilityLabel={
              account
                ? `Paying from ${account.bankName}, ending ${account.maskedNumber.slice(-4)}. Change`
                : 'Choose an account'
            }
            style={styles.field}
          >
            <Text numberOfLines={1} style={styles.fill} maxFontSizeMultiplier={1.4}>
              {account
                ? `${account.bankName} ${account.maskedNumber.slice(-4)}`
                : accounts.isError
                  ? 'Accounts didn’t load. Try again'
                  : 'Loading accounts'}
            </Text>
            <Icon name="chevron" color={theme.muted} size={19} />
          </Press>
        </View>
      </Stage>

      <Sheet visible={choosing} onClose={() => setChoosing(false)} title="Pay from">
        <View style={styles.bleed}>
          <Group>
            {accounts.data?.map((entry) => (
              <Row
                key={entry.id}
                leading={<Monogram text={entry.bankShort} />}
                title={entry.bankName}
                detail={`${entry.maskedNumber}${entry.isDefault ? ', default' : ''}`}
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
        title={`Pay ${payee.verifiedName} again?`}
        body={`You sent them ${formatPaise(amount)} less than two minutes ago. Only pay if you mean to send it twice.`}
        action={`Pay ${formatPaise(amount)} again`}
        onConfirm={() => begin(true)}
        loading={start.isPending}
        cancel="Don’t pay"
      />
      <ApprovalSheet
        visible={paymentId !== null}
        onClose={() => setPaymentId(null)}
        title={`${formatPaise(amount)} to ${payee.verifiedName}`}
        summary={
          <>
            <Text muted>{payee.vpa}</Text>
            {look ? <Text variant="strong">{look}</Text> : null}
          </>
        }
        approveLabel={`Approve ${formatPaise(amount)}`}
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
  ends: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24 },
  payee: { flexShrink: 1 },
  name: { fontSize: 20, lineHeight: 24 },
  asideShort: { minHeight: 21 },
  aside: { minHeight: 42, paddingTop: 2 },
  fields: { paddingHorizontal: GUTTER },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52 },
  hairline: { height: 1 },
  note: { flex: 1, height: 52, padding: 0, fontFamily: FONT.regular, fontSize: 17.5 },
  noRing: Platform.select({ web: { outlineStyle: 'none' } as object, default: {} }),
  usual: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 52 },
  chip: { minHeight: 42, borderRadius: RADIUS.control, paddingHorizontal: 16, justifyContent: 'center' },
  bleed: { marginHorizontal: -GUTTER },
});
