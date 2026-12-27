import { useEffect } from 'react';
import { Image, StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

export const ART = {
  hero: require('../../assets/art/hero.webp') as number,
  payee: require('../../assets/art/payee.webp') as number,
  lock: require('../../assets/art/lock.webp') as number,
  device: require('../../assets/art/device.webp') as number,
  card: require('../../assets/art/card.webp') as number,
  flow: require('../../assets/art/flow.webp') as number,
  coin: require('../../assets/art/coin.webp') as number,
  coinGrey: require('../../assets/art/coin-grey.webp') as number,
  spin: require('../../assets/art/spin.webp') as number,
};

/** Rendered artwork on a clear ground. It always says something the words beside it already say. */
export function Art({
  name,
  style,
  cover,
}: {
  name: keyof typeof ART;
  style?: StyleProp<ImageStyle>;
  /** Fills the box edge to edge, so a ribbon runs off the screen instead of stopping short. */
  cover?: boolean;
}) {
  return (
    <Image
      source={ART[name]}
      style={style}
      resizeMode={cover ? 'cover' : 'contain'}
      fadeDuration={0}
      accessible={false}
      alt=""
    />
  );
}

const FRAMES = 30;
const COLUMNS = 6;

/** The coin turning over while money is on its way. The sheet holds half a turn; both faces match. */
export function SpinningCoin({ size }: { size: number }) {
  const still = useReducedMotion();
  const frame = useSharedValue(0);
  useEffect(() => {
    if (!still) frame.set(withRepeat(withTiming(FRAMES, { duration: 900, easing: Easing.linear }), -1));
    return () => cancelAnimation(frame);
  }, [frame, still]);
  const sheet = useAnimatedStyle(() => {
    const index = Math.floor(frame.get()) % FRAMES;
    return {
      transform: [{ translateX: -(index % COLUMNS) * size }, { translateY: -Math.floor(index / COLUMNS) * size }],
    };
  });
  return (
    <View style={[styles.window, { width: size, height: size }]}>
      <Animated.Image
        source={ART.spin}
        resizeMethod="scale"
        fadeDuration={0}
        accessible={false}
        style={[{ width: size * COLUMNS, height: (size * FRAMES) / COLUMNS }, sheet]}
      />
    </View>
  );
}

/** Decodes the coin while the payment is being reviewed, so it is there the moment the payment leaves. */
export function WarmCoin() {
  return (
    <View
      style={styles.warm}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {[ART.spin, ART.coin, ART.flow].map((source) => (
        <Image
          key={source}
          source={source}
          resizeMethod="scale"
          style={styles.speck}
          fadeDuration={0}
          accessible={false}
          alt=""
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  window: { overflow: 'hidden' },
  warm: { position: 'absolute', opacity: 0.01, width: 3, height: 1, flexDirection: 'row' },
  speck: { width: 1, height: 1 },
});
