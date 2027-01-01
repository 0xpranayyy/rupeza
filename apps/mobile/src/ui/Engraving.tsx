import { useEffect, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';
import type { SealState } from './Seal';

const WAVES = require('../../assets/note/waves.webp') as number;
const INNER = require('../../assets/note/rosette-inner.webp') as number;
const OUTER = require('../../assets/note/rosette-outer.webp') as number;

const COLOR_CHANGE = 200;
const SPIN = 9000;
/** The clear middle of the rosette, as a share of its size. */
export const CLEAR = 0.44;

/** What a screen is printed on. Its colour turns over smoothly when the amount moves to another note. */
export function Ground() {
  const { background, ink, engraved } = useTheme();
  const still = useReducedMotion();
  const color = useAnimatedStyle(
    () => ({ backgroundColor: withTiming(background, { duration: still ? 0 : COLOR_CHANGE }) }),
    [background, still],
  );
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.ground, color]}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {engraved ? (
        <Image source={WAVES} tintColor={ink} resizeMode="cover" fadeDuration={0} style={styles.waves} />
      ) : null}
    </Animated.View>
  );
}

/**
 * The middle of a payment. Its inner rings turn while money is on its way and hold still while the bank is
 * asked. The outer ring opens only when the money has arrived. If nothing was paid, what is left fades.
 */
export function Rosette({ size, state, children }: { size: number; state: SealState; children?: ReactNode }) {
  const { ink, muted } = useTheme();
  const still = useReducedMotion();
  const turn = useSharedValue(0);
  const open = useSharedValue(state === 'paid' ? 1 : 0);
  const gone = state === 'failed' || state === 'returned';

  useEffect(() => {
    if (still) {
      cancelAnimation(turn);
      open.set(state === 'paid' ? 1 : 0);
      return;
    }
    if (state === 'sending') {
      open.set(0);
      turn.set(withRepeat(withTiming(turn.get() + 360, { duration: SPIN, easing: Easing.linear }), -1, false));
      return;
    }
    // Slows to a stop wherever it is. Every petal is alike, so there is no top to come back to.
    const at = turn.get() % 360;
    cancelAnimation(turn);
    turn.set(at);
    turn.set(withTiming(Math.ceil((at + 9) / 36) * 36, { duration: 520, easing: Easing.out(Easing.cubic) }));
    open.set(
      state === 'paid' ? withDelay(120, withSpring(1, { damping: 15, stiffness: 170, mass: 1 })) : withTiming(0),
    );
  }, [state, still, turn, open]);

  const inner = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  const outer = useAnimatedStyle(() => ({
    opacity: Math.min(1, open.get() * 1.4),
    transform: [{ scale: 0.72 + 0.28 * open.get() }],
  }));

  const box = { width: size, height: size };
  return (
    <View style={[styles.rosette, box]}>
      <View
        style={[StyleSheet.absoluteFill, { opacity: gone ? 0.3 : 0.6 }]}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        <Animated.View style={[StyleSheet.absoluteFill, outer]}>
          <Image source={OUTER} tintColor={ink} fadeDuration={0} resizeMethod="scale" style={box} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, inner]}>
          <Image source={INNER} tintColor={gone ? muted : ink} fadeDuration={0} resizeMethod="scale" style={box} />
        </Animated.View>
      </View>
      <View style={{ width: size * CLEAR, alignItems: 'center' }}>{children}</View>
    </View>
  );
}

/** Reads the rosette in before it is needed, so it is there the moment a payment is approved. */
export function RosetteAhead() {
  return (
    <View style={styles.ahead} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <Image source={INNER} resizeMethod="scale" style={styles.dot} />
      <Image source={OUTER} resizeMethod="scale" style={styles.dot} />
    </View>
  );
}

const styles = StyleSheet.create({
  ground: { overflow: 'hidden' },
  waves: { width: '100%', height: '100%', opacity: 0.17 },
  rosette: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  ahead: { position: 'absolute', width: 1, height: 1, opacity: 0.01 },
  dot: { position: 'absolute', width: 1, height: 1 },
});
