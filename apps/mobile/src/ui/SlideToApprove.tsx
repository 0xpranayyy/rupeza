import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { feedback } from '@/data/feedback';
import { haptic } from '@/data/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { RADIUS } from '@/theme/tokens';
import { Icon } from './Icon';
import { Button } from './Button';
import { Text } from './Text';
import { t } from '@/i18n';

const HEIGHT = 64;
const KNOB = 56;
const ARMED = 0.86;
const STEPS = 5;
/** Inside the track's own hairline. */
const INSET = (HEIGHT - KNOB) / 2 - 1;

/**
 * Money only moves when it is moved: a tap never pays. Screen-reader and
 * reduced-motion users get a plain button that does the same thing.
 */
export function SlideToApprove({ label, onApprove, busy }: { label: string; onApprove: () => void; busy: boolean }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const [reader, setReader] = useState(false);
  const [track, setTrack] = useState(0);
  const x = useSharedValue(0);
  const step = useSharedValue(0);
  const end = Math.max(track - KNOB - INSET * 2, 1);

  useEffect(() => {
    // Browsers can't tell, and react-native-web answers "yes" to be safe.
    if (Platform.OS === 'web') return;
    void AccessibilityInfo.isScreenReaderEnabled().then(setReader);
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setReader);
    return () => subscription.remove();
  }, []);

  const approve = () => {
    feedback.sent();
    onApprove();
  };

  const pan = Gesture.Pan()
    .enabled(!busy)
    .onUpdate((event) => {
      const next = Math.min(Math.max(event.translationX, 0), end);
      x.set(next);
      // Four light detents on the way, then a firmer one where letting go approves.
      const reached = next > end * ARMED ? STEPS : Math.floor((next / (end * ARMED)) * STEPS);
      if (reached === step.get()) return;
      if (reached > step.get()) scheduleOnRN(reached === STEPS ? haptic.armed : haptic.tick);
      step.set(reached);
    })
    .onEnd((event) => {
      // Where the finger lifted, which a quick slide can reach before the last update does.
      if (Math.max(event.translationX, x.get()) > end * ARMED) {
        x.value = withTiming(end, { duration: 90 });
        scheduleOnRN(approve);
      } else {
        step.set(0);
        x.value = withSpring(0, { damping: 24, stiffness: 260, mass: 1 });
      }
    });
  const tap = Gesture.Tap()
    .enabled(!busy)
    .onEnd(() => {
      // Shows what to do instead of doing it.
      x.value = withSequence(
        withTiming(34, { duration: 160 }),
        withSpring(0, { damping: 14, stiffness: 240, mass: 1 }),
      );
    });

  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const fill = useAnimatedStyle(() => ({ width: x.value + KNOB + INSET * 2 }));
  const words = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, end * 0.5], [1, 0]) }));

  if (reader || still || busy)
    return <Button label={label} loading={busy} onPress={approve} style={{ minHeight: HEIGHT }} />;

  return (
    <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
      <View
        testID="slide-to-approve"
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={approve}
        onLayout={(event) => setTrack(event.nativeEvent.layout.width)}
        style={[
          styles.track,
          { backgroundColor: theme.engraved ? theme.background : theme.surface, borderColor: theme.rule },
        ]}
      >
        <Animated.View style={[styles.words, words]}>
          <Text variant="strong" color={theme.ink} maxFontSizeMultiplier={1.3}>
            {/* The amount is in the heading just above, and always in the spoken label. */}
            {t('Slide to approve')}
          </Text>
        </Animated.View>
        <Animated.View style={[styles.fill, { backgroundColor: theme.action }, fill]} />
        <Animated.View style={[styles.knob, { backgroundColor: theme.action }, knob]}>
          <Icon name="forward" color={theme.onAction} size={26} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  track: { height: HEIGHT, borderRadius: RADIUS.control, overflow: 'hidden', justifyContent: 'center', borderWidth: 1 },
  words: { position: 'absolute', left: KNOB, right: 12, alignItems: 'center' },
  fill: { position: 'absolute', left: 0, height: HEIGHT, borderRadius: RADIUS.control },
  knob: {
    position: 'absolute',
    left: INSET,
    width: KNOB,
    height: KNOB,
    borderRadius: RADIUS.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
