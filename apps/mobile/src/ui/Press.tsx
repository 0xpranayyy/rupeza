import type { PropsWithChildren } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { haptic } from '@/data/haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const SPRING = { damping: 22, stiffness: 420, mass: 0.6 };

interface PressProps extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  /** How far it gives under the finger. Wide things should give less. */
  give?: number;
  /** For controls that bring their own touch feedback. */
  quiet?: boolean;
}

export function Press({
  style,
  give = 0.97,
  quiet,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  children,
  ...rest
}: PropsWithChildren<PressProps>) {
  const still = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled ?? false }}
      disabled={disabled}
      {...rest}
      onPressIn={(event) => {
        if (!still) scale.set(withSpring(give, SPRING));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        scale.set(withSpring(1, SPRING));
        onPressOut?.(event);
      }}
      onPress={(event) => {
        if (!quiet) haptic.press();
        onPress?.(event);
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}
