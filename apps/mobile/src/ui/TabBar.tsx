import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { TabIcon, type TabName } from './Icon';
import { Press } from './Press';
import { FONT, Text } from './Text';
import { useFrame } from './useFrame';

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
        <Animated.View
          style={[
            styles.pill,
            { width: slot, backgroundColor: theme.name === 'dark' ? '#373735' : theme.sunken },
            pill,
          ]}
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
              <TabIcon
                name={route.name as TabName}
                on={on}
                color={on ? theme.ink : theme.muted}
                ground={theme.name === 'dark' ? '#373735' : theme.sunken}
              />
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
    boxShadow: '0 10px 30px rgba(0,0,0,0.16)',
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
  item: { height: 56, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontSize: 12, lineHeight: 15, fontFamily: FONT.medium, letterSpacing: 0 },
});
