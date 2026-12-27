import {
  formatPaise,
  groupIndian,
  MAX_PAYMENT,
  MIN_PAYMENT,
  parseRupees,
  speakPaise,
  spellPaise,
  toUpiAmount,
  type Paise,
} from '@rupeza/core';
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import type { RootScreen } from '@/app/navigation';
import { usePast, usualAmounts } from '@/data/habits';
import { haptic } from '@/data/haptics';
import { formatDay } from '@/data/time';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Avatar } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { VERIFIED, VerifiedMark } from '@/ui/Icon';
import { Keypad, typeAmount } from '@/ui/Keypad';
import { Stage } from '@/ui/Page';
import { Press } from '@/ui/Press';
import { FONT, Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';

/** Groups the rupees while leaving a half-typed "12." or "12.5" as it was typed. */
function display(typed: string): string {
  if (!typed) return '0';
  const [whole = '0', fraction] = typed.split('.');
  return groupIndian(whole) + (fraction === undefined ? '' : `.${fraction}`);
}

const lower = (day: string) => (day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : `on ${day}`);

export function Amount({ navigation, route }: RootScreen<'Amount'>) {
  const { payee, amount: preset, note: presetNote } = route.params;
  const theme = useTheme();
  const { short } = useFrame();
  const still = useReducedMotion();
  const [typed, setTyped] = useState(preset ? toUpiAmount(preset).replace(/\.00$/, '') : '');
  const [note, setNote] = useState(presetNote ?? '');
  const shake = useSharedValue(0);
  const shaking = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const value = parseRupees(typed.replace(/\.$/, '')) ?? 0;
  const tooMuch = value > MAX_PAYMENT;
  const ready = value >= MIN_PAYMENT && !tooMuch;
  const shown = display(typed);
  const size = shown.length > 9 ? 48 : shown.length > 6 || short ? 58 : 72;

  const past = usePast(payee.vpa);
  const usual = past ? usualAmounts(past) : [];
  const latest = past?.[0];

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
    setTyped(next);
  };

  const proceed = () => {
    const amount = parseRupees(typed.replace(/\.$/, ''));
    if (!amount) return;
    // One key for this intent, reused by every retry of it from here on.
    navigation.navigate('Review', {
      payee,
      amount,
      note: note.trim() || undefined,
      idempotencyKey: Crypto.randomUUID(),
    });
  };

  return (
    <Stage footer={<Button label="Review" onPress={proceed} disabled={!ready} />}>
      <View
        style={[styles.payee, short && styles.payeeShort]}
        accessible
        accessibilityLabel={`Paying ${payee.verifiedName}, name confirmed, ${payee.vpa}`}
      >
        <Avatar name={payee.verifiedName} vpa={payee.vpa} merchant={payee.isMerchant} size={short ? 42 : 56} />
        <View style={short ? undefined : styles.stacked}>
          <View style={[styles.name, !short && styles.nameGap]}>
            <Text variant="heading" align="center" style={styles.shrink}>
              {payee.verifiedName}
            </Text>
            <VerifiedMark size={20} color={VERIFIED} on="#FFFFFF" />
          </View>
          <Text variant="small" muted>
            {payee.vpa}
          </Text>
        </View>
      </View>

      <View style={styles.middle}>
        <Animated.View
          style={shaking}
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={value > 0 ? speakPaise(value as never) : 'No amount yet'}
        >
          <Text
            variant="poster"
            color={typed ? theme.ink : theme.muted}
            align="center"
            figures
            maxFontSizeMultiplier={1.1}
            style={{ fontSize: size, lineHeight: size * 1.16, letterSpacing: -size * 0.045 }}
          >
            <Text
              variant="poster"
              color={theme.muted}
              maxFontSizeMultiplier={1.1}
              style={{ fontFamily: FONT.medium, fontSize: size * 0.92, lineHeight: size * 1.16, letterSpacing: 1 }}
            >
              ₹
            </Text>
            {shown}
          </Text>
        </Animated.View>
        {tooMuch ? (
          <Text variant="small" color={theme.negative} align="center" accessibilityRole="alert">
            One payment can be at most {formatPaise(MAX_PAYMENT)}
          </Text>
        ) : null}
        {tooMuch ? null : (
          <Text variant="small" muted align="center" numberOfLines={2} accessible={false} style={styles.spelled}>
            {value >= 1_000_00
              ? spellPaise(value as Paise)
              : !typed && latest
                ? `Last time you paid ${formatPaise(latest.amount)}, ${lower(formatDay(latest.createdAt))}`
                : ' '}
          </Text>
        )}
        <TextInput
          value={note}
          onChangeText={(text) => setNote(text.slice(0, 80))}
          placeholder="Add a note"
          placeholderTextColor={theme.muted}
          accessibilityLabel="Note, optional"
          selectionColor={theme.ink}
          maxFontSizeMultiplier={1.4}
          returnKeyType="done"
          style={[styles.note, styles.noRing, { backgroundColor: theme.sunken, color: theme.ink }]}
        />
      </View>

      {usual.length > 0 ? (
        <View style={[styles.usual, typed ? styles.gone : null]} pointerEvents={typed ? 'none' : 'auto'}>
          {usual.map((amount) => (
            <Press
              key={amount}
              quiet
              disabled={Boolean(typed)}
              accessibilityElementsHidden={Boolean(typed)}
              importantForAccessibility={typed ? 'no-hide-descendants' : 'auto'}
              accessibilityLabel={`Use ${speakPaise(amount)}, as before`}
              onPress={() => {
                haptic.tap();
                setTyped(toUpiAmount(amount).replace(/\.00$/, ''));
              }}
              style={[styles.chip, { backgroundColor: theme.surface, borderColor: theme.edge }]}
            >
              <Text variant="small" figures style={styles.chipText} maxFontSizeMultiplier={1.3}>
                {formatPaise(amount)}
              </Text>
            </Press>
          ))}
        </View>
      ) : null}
      <View style={styles.pad}>
        <Keypad compact={short} onKey={press} onClear={() => setTyped('')} />
      </View>
    </Stage>
  );
}

const styles = StyleSheet.create({
  spelled: { maxWidth: 300 },
  usual: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingBottom: 10 },
  gone: { opacity: 0 },
  chip: { minHeight: 38, borderRadius: 19, borderWidth: 1, paddingHorizontal: 16, justifyContent: 'center' },
  chipText: { fontFamily: FONT.medium },
  payee: { alignItems: 'center', gap: 3, paddingHorizontal: GUTTER, paddingTop: 2 },
  payeeShort: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  stacked: { alignItems: 'center', gap: 3 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nameGap: { paddingTop: 8 },
  shrink: { flexShrink: 1 },
  middle: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: GUTTER,
  },
  note: {
    minHeight: 42,
    minWidth: 124,
    maxWidth: '100%',
    borderRadius: 23,
    paddingHorizontal: 20,
    paddingVertical: 10,
    fontFamily: FONT.regular,
    fontSize: 15.5,
    textAlign: 'center',
  },
  noRing: Platform.select({ web: { outlineStyle: 'none' } as object, default: {} }),
  pad: { paddingHorizontal: GUTTER - 4, paddingBottom: 6 },
});
