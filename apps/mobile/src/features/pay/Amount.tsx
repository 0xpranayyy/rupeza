import { formatPaise, groupIndian, MAX_PAYMENT, MIN_PAYMENT, parseRupees, speakPaise, toUpiAmount } from '@rupeza/core';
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
import { haptic } from '@/data/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, toneForVpa } from '@/theme/tokens';
import { Avatar } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { VerifiedMark } from '@/ui/Icon';
import { Keypad, typeAmount } from '@/ui/Keypad';
import { ScenePage } from '@/ui/Page';
import { FONT, Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';

/** Groups the rupees while leaving a half-typed "12." or "12.5" as it was typed. */
function display(typed: string): string {
  if (!typed) return '0';
  const [whole = '0', fraction] = typed.split('.');
  return groupIndian(whole) + (fraction === undefined ? '' : `.${fraction}`);
}

export function Amount({ navigation, route }: RootScreen<'Amount'>) {
  const { payee, amount: preset, note: presetNote } = route.params;
  const theme = useTheme();
  const scene = theme.scenes[toneForVpa(payee.vpa)];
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
  const size = shown.length > 9 ? 50 : shown.length > 6 || short ? 62 : 78;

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
    <ScenePage
      scene={scene}
      stops={short ? [0, 0.17, 0.28, 1] : [0, 0.22, 0.34, 1]}
      footer={<Button label="Review" scene={scene} onPress={proceed} disabled={!ready} />}
    >
      <View
        style={[styles.payee, short && styles.payeeShort]}
        accessible
        accessibilityLabel={`Paying ${payee.verifiedName}, name confirmed, ${payee.vpa}`}
      >
        <Avatar name={payee.verifiedName} vpa={payee.vpa} merchant={payee.isMerchant} size={short ? 46 : 68} onScene />
        <View style={short ? undefined : styles.stacked}>
          <View style={[styles.name, !short && styles.nameGap]}>
            <Text variant="heading" color={scene.onWash} align="center" style={styles.shrink}>
              {payee.verifiedName}
            </Text>
            <VerifiedMark size={20} color={scene.onWash} on={scene.wash} />
          </View>
          <Text variant="small" color={scene.onWash}>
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
            color={scene.onDeep}
            align="center"
            figures
            maxFontSizeMultiplier={1.1}
            style={{ fontSize: size, lineHeight: size * 1.06, opacity: typed ? 1 : 0.62 }}
          >
            <Text
              variant="poster"
              color={scene.bright}
              maxFontSizeMultiplier={1.1}
              style={{ fontSize: size * 0.7, lineHeight: size * 1.06 }}
            >
              ₹
            </Text>
            {shown}
          </Text>
        </Animated.View>
        {tooMuch ? (
          <Text variant="small" color={scene.onDeep} align="center" accessibilityRole="alert">
            One payment can be at most {formatPaise(MAX_PAYMENT)}
          </Text>
        ) : null}
        <TextInput
          value={note}
          onChangeText={(text) => setNote(text.slice(0, 80))}
          placeholder="Add a note"
          placeholderTextColor={scene.onDeep}
          accessibilityLabel="Note, optional"
          selectionColor={scene.bright}
          maxFontSizeMultiplier={1.4}
          returnKeyType="done"
          style={[styles.note, styles.noRing, { backgroundColor: scene.raised, color: scene.onDeep }]}
        />
      </View>

      <View style={styles.pad}>
        <Keypad scene={scene} compact={short} onKey={press} onClear={() => setTyped('')} />
      </View>
    </ScenePage>
  );
}

const styles = StyleSheet.create({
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
    minHeight: 46,
    minWidth: 140,
    maxWidth: '100%',
    borderRadius: 23,
    paddingHorizontal: 20,
    paddingVertical: 10,
    fontFamily: FONT.semibold,
    fontSize: 16,
    textAlign: 'center',
  },
  noRing: Platform.select({ web: { outlineStyle: 'none' } as object, default: {} }),
  pad: { paddingHorizontal: GUTTER - 4, paddingBottom: 6 },
});
