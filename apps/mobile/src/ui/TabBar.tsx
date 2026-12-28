import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { FLOAT, GUTTER, RADIUS } from '@/theme/tokens';
import { Icon } from './Icon';
import { Press } from './Press';
import { FONT, Text } from './Text';
import { useFrame } from './useFrame';
import { t } from '@/i18n';

const ICONS = { Home: 'home', Activity: 'activity', Accounts: 'accounts', You: 'you' } as const;
const HEIGHT = 68;
const PAD = 6;

const useLift = () => Math.max(useSafeAreaInsets().bottom, 14);
/** What a list must leave free at its end, so its last row clears the bar. */
export const useTabSpace = () => HEIGHT + useLift() + 20;

/** Floats over the page. The mark behind the open tab slides to the next one. */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const theme = useTheme();
  const lift = useLift();
  const still = useReducedMotion();
  const { width } = useFrame();
  const slot = (width - GUTTER * 2 - PAD * 2 - 2) / state.routes.length;
  const at = state.index * slot;
  const x = useSharedValue(at);

  useEffect(() => {
    x.set(still ? at : withSpring(at, { damping: 28, stiffness: 320, mass: 1 }));
  }, [at, x, still]);
  const mark = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View
      style={[styles.tabs, { bottom: lift, backgroundColor: theme.raised, borderColor: theme.rule }]}
      accessibilityRole="tablist"
    >
      <Animated.View style={[styles.mark, { width: slot, backgroundColor: theme.background }, mark]} />
      {state.routes.map((route, index) => {
        const on = index === state.index;
        const color = on ? theme.ink : theme.muted;
        const name = ICONS[route.name as keyof typeof ICONS];
        return (
          <Press
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={t(route.name as keyof typeof ICONS)}
            accessibilityState={{ selected: on }}
            onPress={() => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!on && !event.defaultPrevented) navigation.navigate(route.name);
            }}
            style={styles.tab}
          >
            {on ? <Icon name={name} filled color={color} size={24} /> : <Icon name={name} color={color} size={24} />}
            <Text color={color} maxFontSizeMultiplier={1.2} style={styles.label}>
              {t(route.name as keyof typeof ICONS)}
            </Text>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    position: 'absolute',
    left: GUTTER,
    right: GUTTER,
    height: HEIGHT,
    flexDirection: 'row',
    padding: PAD,
    borderWidth: 1,
    borderRadius: RADIUS.group,
    borderCurve: 'continuous',
    boxShadow: FLOAT,
  },
  mark: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: RADIUS.control,
    borderCurve: 'continuous',
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 1 },
  label: { fontSize: 13.5, lineHeight: 17, fontFamily: FONT.medium },
});
