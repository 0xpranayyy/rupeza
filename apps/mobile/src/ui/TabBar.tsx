import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { LINE } from '@/theme/tokens';
import { Icon } from './Icon';
import { Press } from './Press';
import { FONT, Text } from './Text';
import { useFrame } from './useFrame';

const ICONS = { Home: 'home', Activity: 'activity', Accounts: 'accounts', You: 'you' } as const;
const HEIGHT = 62;
const BAR = 44;
/** What a list must leave free at its end. */
export const TAB_SPACE = 24;

/** A short line marks the open tab, and slides to the next one. */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const { width } = useFrame();
  const slot = width / state.routes.length;
  const at = state.index * slot + (slot - BAR) / 2;
  const x = useSharedValue(at);

  useEffect(() => {
    x.set(still ? at : withSpring(at, { damping: 28, stiffness: 320, mass: 1 }));
  }, [at, x, still]);
  const bar = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View
      style={[
        styles.tabs,
        { backgroundColor: theme.background, borderTopColor: theme.rule, paddingBottom: insets.bottom },
      ]}
      accessibilityRole="tablist"
    >
      <Animated.View style={[styles.bar, { backgroundColor: theme.ink }, bar]} />
      {state.routes.map((route, index) => {
        const on = index === state.index;
        const color = on ? theme.ink : theme.muted;
        const name = ICONS[route.name as keyof typeof ICONS];
        return (
          <Press
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={route.name}
            accessibilityState={{ selected: on }}
            onPress={() => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!on && !event.defaultPrevented) navigation.navigate(route.name);
            }}
            style={styles.tab}
          >
            {on ? <Icon name={name} filled color={color} size={25} /> : <Icon name={name} color={color} size={25} />}
            <Text color={color} maxFontSizeMultiplier={1.2} style={styles.label}>
              {route.name}
            </Text>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', borderTopWidth: 1 },
  bar: { position: 'absolute', top: -1, left: 0, width: BAR, height: LINE.small + 1 },
  tab: { flex: 1, height: HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 2, paddingTop: 4 },
  label: { fontSize: 13.5, lineHeight: 17, fontFamily: FONT.medium },
});
