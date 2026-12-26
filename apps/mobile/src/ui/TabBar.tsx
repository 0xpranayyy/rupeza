import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { Icon, type IconName } from './Icon';
import { Press } from './Press';
import { Text } from './Text';
import { useFrame } from './useFrame';

const ICONS: Record<string, IconName> = { Home: 'home', Activity: 'activity', Accounts: 'accounts', You: 'you' };
const SIDE = 16;
const INSET = 5;
export const TAB_SPACE = 104;

/** A solid pill that floats over the list, which fades out beneath it. */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const { width } = useFrame();
  const slot = (width - SIDE * 2 - INSET * 2) / state.routes.length;
  const x = useSharedValue(state.index * slot);

  useEffect(() => {
    const target = state.index * slot;
    x.value = still ? target : withSpring(target, { damping: 26, stiffness: 300, mass: 1 });
  }, [state.index, slot, x, still]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View pointerEvents="box-none" style={[styles.bar, { paddingBottom: Math.max(insets.bottom - 6, 10) }]}>
      <LinearGradient
        pointerEvents="none"
        colors={[`${theme.background}00`, `${theme.background}EB`, theme.background]}
        locations={[0, 0.42, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[styles.items, { backgroundColor: theme.surface, borderColor: theme.edge }]}
        accessibilityRole="tablist"
      >
        <Animated.View style={[styles.pill, { width: slot, backgroundColor: theme.sunken }, pill]} />
        {state.routes.map((route, index) => {
          const on = index === state.index;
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
              style={[styles.item, { width: slot }]}
            >
              <Icon name={ICONS[route.name] ?? 'home'} color={on ? theme.ink : theme.muted} weight={on ? 2.2 : 1.8} />
              <Text
                variant="small"
                color={on ? theme.ink : theme.muted}
                maxFontSizeMultiplier={1.2}
                style={styles.label}
              >
                {route.name}
              </Text>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 30, paddingHorizontal: SIDE },
  items: {
    flexDirection: 'row',
    padding: INSET - 1,
    borderWidth: 1,
    borderRadius: 36,
    borderCurve: 'continuous',
  },
  pill: {
    position: 'absolute',
    top: INSET - 1,
    bottom: INSET - 1,
    left: INSET - 1,
    borderRadius: 31,
    borderCurve: 'continuous',
  },
  item: { height: 60, alignItems: 'center', justifyContent: 'center', gap: 1 },
  label: { fontSize: 13.5, lineHeight: 17 },
});
