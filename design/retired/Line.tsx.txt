import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import type { PaymentStatus } from '@rupeza/core';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';
import { LINE, type Theme } from '@/theme/tokens';
import { useFrame } from './useFrame';

/**
 * Where the money is. The line starts at you, sets off when you approve, stops
 * partway while the bank is asked, reaches the other side once paid, breaks if
 * it fails, and draws back when money is returned.
 */
export type LineState = 'start' | 'sending' | 'waiting' | 'paid' | 'failed' | 'returned';

const REACH: Record<LineState, number> = {
  start: 0.12,
  sending: 0.5,
  waiting: 0.58,
  paid: 1,
  failed: 0.44,
  returned: 0.12,
};
/** Where the far side of a broken line begins. */
const FAR = 0.62;
const GLIDE = Easing.out(Easing.cubic);

export function lineFor(status: PaymentStatus): LineState {
  switch (status) {
    case 'CREATED':
      return 'start';
    case 'AWAITING_PIN':
    case 'PENDING':
      return 'waiting';
    case 'SUCCESS':
      return 'paid';
    case 'REVERSED':
      return 'returned';
    default:
      return 'failed';
  }
}

export function statusColor(theme: Theme, status: PaymentStatus): string {
  const state = lineFor(status);
  return state === 'paid' ? theme.positive : state === 'failed' ? theme.negative : theme.ink;
}

/** Decoration for the eye only: the words beside it always say the same thing. */
export function Line({ state }: { state: LineState }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const { width } = useFrame();
  const reach = useSharedValue(REACH[state]);
  const settled = useSharedValue(state === 'paid' || state === 'failed' ? 1 : 0);
  const broken = useSharedValue(state === 'failed' ? 1 : 0);

  useEffect(() => {
    const to = REACH[state];
    const final = state === 'paid' || state === 'failed';
    if (still) {
      reach.set(to);
      settled.set(final ? 1 : 0);
      broken.set(state === 'failed' ? 1 : 0);
      return;
    }
    if (state === 'failed') {
      // It nearly gets there, then parts.
      reach.set(
        withSequence(
          withTiming(FAR, { duration: 220, easing: GLIDE }),
          withTiming(to, { duration: 260, easing: GLIDE }),
        ),
      );
      broken.set(withDelay(200, withTiming(1, { duration: 80 })));
      settled.set(withDelay(200, withTiming(1, { duration: 160 })));
      return;
    }
    broken.set(0);
    reach.set(withTiming(to, { duration: state === 'sending' ? 1600 : 420, easing: GLIDE }));
    settled.set(final ? withDelay(240, withTiming(1, { duration: 200 })) : withTiming(0, { duration: 120 }));
  }, [state, still, reach, settled, broken]);

  const end = state === 'failed' ? theme.negative : theme.positive;
  const near = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(settled.get(), [0, 1], [theme.ink, end]),
    transform: [{ translateX: (reach.get() - 1) * width }],
  }));
  const far = useAnimatedStyle(() => ({ opacity: broken.get() }));

  return (
    <View style={[styles.track, { width }]} accessible={false} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, near]} />
      <Animated.View
        style={[styles.far, { left: width * FAR, width: width * (1 - FAR), backgroundColor: theme.negative }, far]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: LINE.wide, overflow: 'hidden' },
  far: { position: 'absolute', top: 0, bottom: 0 },
});
