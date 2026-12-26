import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { Mark } from './Brand';

/** The milled edge of a coin: one path, so turning it costs a single layer. */
const EDGE = Array.from({ length: 60 }, (_, index) => {
  const angle = (index / 60) * Math.PI * 2;
  const at = (radius: number) =>
    `${(50 + Math.cos(angle) * radius).toFixed(2)} ${(50 + Math.sin(angle) * radius).toFixed(2)}`;
  return `M${at(40)}L${at(48)}`;
}).join('');

/** A coin turning over while money is on its way. */
export function Turning({ size }: { size: number }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!still) turn.set(withRepeat(withTiming(360, { duration: 2400, easing: Easing.inOut(Easing.cubic) }), -1));
  }, [turn, still]);
  const coin = useAnimatedStyle(() => ({ transform: [{ perspective: 700 }, { rotateY: `${turn.get()}deg` }] }));
  return (
    <Animated.View style={[{ width: size, height: size }, coin]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Path d={EDGE} stroke={theme.ink} strokeWidth={1.7} strokeLinecap="round" />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.middle]}>
        <Mark size={size * 0.36} color={theme.ink} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ middle: { alignItems: 'center', justifyContent: 'center' } });
