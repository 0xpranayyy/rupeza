import type { PaymentStatus } from '@rupeza/core';
import { memo, useEffect, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { mix } from '@/theme/color';
import { useTheme } from '@/theme/ThemeProvider';
import type { Theme } from '@/theme/tokens';
import { sealOf } from './engraving';
import { BIG, SMALL } from './sealMasks';
import { FONT, Text } from './Text';

/**
 * Where the money is. A seal turns, part-drawn, while a payment is on its way.
 * It completes when the money arrives, holds still while the bank is asked,
 * cracks if the payment fails, and all but goes when money is returned.
 */
export type SealState = 'sending' | 'waiting' | 'paid' | 'failed' | 'returned';

export function sealFor(status: PaymentStatus): SealState {
  switch (status) {
    case 'SUCCESS':
      return 'paid';
    case 'REVERSED':
      return 'returned';
    case 'CREATED':
    case 'AWAITING_PIN':
    case 'PENDING':
      return 'waiting';
    default:
      return 'failed';
  }
}

export function statusColor(theme: Theme, status: PaymentStatus): string {
  const state = sealFor(status);
  return state === 'paid' ? theme.positive : state === 'failed' ? theme.negative : theme.ink;
}

/** Inks are mixed for a dark ground; on paper they need a little more weight. */
const onGround = (color: string, theme: Theme) => (theme.name === 'light' ? mix(color, '#000000', 0.14) : color);

/** Two masks, one per ink. */
function Lines({
  masks,
  inks,
  size,
}: {
  masks: readonly [number, number];
  inks: readonly [string, string];
  size: number;
}) {
  return masks.map((mask, index) => (
    <Image
      key={index}
      source={mask}
      tintColor={inks[index]}
      fadeDuration={0}
      // Always decoded whole, so `SealAhead` and the seal itself share one copy.
      resizeMethod="scale"
      style={[styles.lines, { width: size, height: size }]}
      accessible={false}
    />
  ));
}

export function initials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => /^[\p{L}\p{N}]/u.test(word));
  const ends = words.length > 1 ? [words[0]!, words.at(-1)!] : words;
  return ends.map((word) => [...word][0]!.toUpperCase()).join('');
}

/** A person or shop: their initials inside their own seal. */
export const Avatar = memo(function Avatar({ id, name, size = 46 }: { id: string; name: string; size?: number }) {
  const theme = useTheme();
  const seal = sealOf(id);
  const inks = [onGround(seal.inks[0], theme), onGround(seal.inks[1], theme)] as const;
  const ground = theme.name === 'light' ? mix(seal.inks[0], '#FFFFFF', 0.82) : mix(seal.inks[0], '#0C0D0C', 0.8);
  return (
    <View
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: ground }]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Lines masks={SMALL[seal.petals][seal.tight ? 'tight' : 'loose']} inks={inks} size={size} />
      <Text
        maxFontSizeMultiplier={1}
        style={{ fontFamily: FONT.semibold, fontSize: size * 0.3, lineHeight: size * 0.38, letterSpacing: 0 }}
      >
        {initials(name)}
      </Text>
    </View>
  );
});

const SPIN = 2600;

/** Decoration for the eye only: the words in and under it always say the same thing. */
export function Seal({
  id,
  size,
  state,
  children,
}: {
  id: string;
  size: number;
  state: SealState;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const still = useReducedMotion();
  const seal = sealOf(id);
  const turn = useSharedValue(0);
  const rest = useSharedValue(state === 'paid' ? 1 : 0);
  const crack = useSharedValue(state === 'failed' ? 1 : 0);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (still) {
      cancelAnimation(turn);
      turn.set(0);
      rest.set(state === 'paid' ? 1 : 0);
      crack.set(state === 'failed' ? 1 : 0);
      return;
    }
    if (state === 'sending') {
      rest.set(0);
      crack.set(0);
      turn.set(withRepeat(withTiming(360, { duration: SPIN, easing: Easing.linear }), -1, false));
      return;
    }
    // Comes round to the top before it settles, so it never jumps back.
    const at = turn.get() % 360;
    cancelAnimation(turn);
    turn.set(at);
    if (at > 0) turn.set(withTiming(360, { duration: 420, easing: Easing.out(Easing.cubic) }));
    if (state === 'paid') {
      rest.set(withDelay(160, withTiming(1, { duration: 320 })));
      scale.set(
        withDelay(
          200,
          withSequence(withTiming(1.035, { duration: 140 }), withSpring(1, { damping: 12, stiffness: 220, mass: 1 })),
        ),
      );
    } else rest.set(withTiming(0, { duration: 160 }));
    crack.set(
      state === 'failed' ? withDelay(200, withSpring(1, { damping: 13, stiffness: 260, mass: 1 })) : withTiming(0),
    );
  }, [state, still, turn, rest, crack, scale]);

  const whole = useAnimatedStyle(() => ({
    transform: [{ translateX: crack.get() * 8 }, { rotate: `${turn.get() % 360}deg` }, { scale: scale.get() }],
  }));
  const second = useAnimatedStyle(() => ({ opacity: rest.get() }));
  const broken = useAnimatedStyle(() => ({
    opacity: crack.get(),
    // Straight away from the other piece, so the gap opens at both ends.
    transform: [{ translateX: -crack.get() * 16 }],
  }));

  const drained = state === 'failed' || state === 'returned';
  const grey = mix(theme.muted, theme.background, 0.25);
  const inks = drained
    ? ([grey, grey] as const)
    : ([onGround(seal.inks[0], theme), onGround(seal.inks[1], theme)] as const);
  const { part, rest: last } = BIG[seal.petals];

  return (
    <View style={[styles.seal, { width: size, height: size }]}>
      <Animated.View
        style={[StyleSheet.absoluteFill, whole]}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        <View style={[StyleSheet.absoluteFill, state === 'returned' && styles.faint]}>
          <Lines masks={part} inks={inks} size={size} />
        </View>
        {state === 'returned' ? null : (
          <Animated.View style={[StyleSheet.absoluteFill, state === 'failed' ? broken : second]}>
            <Lines masks={last} inks={inks} size={size} />
          </Animated.View>
        )}
      </Animated.View>
      <View style={{ width: size * CLEAR, alignItems: 'center' }}>{children}</View>
    </View>
  );
}

/** Reads someone's seal in before it is needed, so it is there the moment a payment is approved. */
export function SealAhead({ id }: { id: string }) {
  const seal = sealOf(id);
  const { part, rest } = BIG[seal.petals];
  return (
    <View style={styles.ahead} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <Lines masks={part} inks={seal.inks} size={1} />
      <Lines masks={rest} inks={seal.inks} size={1} />
    </View>
  );
}

/** The clear middle of a seal, as a share of its size. */
export const CLEAR = 0.42;

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  lines: { position: 'absolute', left: 0, top: 0 },
  ahead: { position: 'absolute', width: 1, height: 1, opacity: 0.01 },
  faint: { opacity: 0.35 },
  seal: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
});
