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
const SIDE = 14;
export const TAB_SPACE = 104;

/** Floats over the list, which fades out beneath it instead of meeting a bar. */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const { width } = useFrame();
  const slot = (width - SIDE * 2) / state.routes.length;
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
        colors={[`${theme.background}00`, `${theme.background}F2`, theme.background]}
        locations={[0, 0.42, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.items} accessibilityRole="tablist">
        <Animated.View
          style={[styles.pill, { width: slot, backgroundColor: theme.surface, borderColor: theme.line }, pill]}
        />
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
              <Icon name={ICONS[route.name] ?? 'home'} color={on ? theme.ink : theme.muted} weight={on ? 2.3 : 1.9} />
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
  items: { flexDirection: 'row' },
  pill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 31, borderWidth: 1 },
  item: { height: 62, alignItems: 'center', justifyContent: 'center', gap: 1 },
  label: { fontSize: 13.5, lineHeight: 17 },
});
