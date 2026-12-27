import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/data/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { FLOAT, RADIUS } from '@/theme/tokens';
import { Text } from './Text';

export function Toast() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { message, id, hide } = useToast();
  useEffect(() => {
    if (!message) return;
    AccessibilityInfo.announceForAccessibility(message);
    const timer = setTimeout(() => hide(id), 2400);
    return () => clearTimeout(timer);
  }, [message, id, hide]);
  if (!message) return null;
  return (
    <View pointerEvents="none" style={[styles.holder, { bottom: insets.bottom + 160 }]}>
      <Animated.View
        key={id}
        entering={FadeInDown.duration(200)}
        exiting={FadeOutDown.duration(160)}
        style={[styles.toast, { backgroundColor: theme.ink }]}
      >
        <Text variant="strong" color={theme.background}>
          {message}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  holder: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  toast: { borderRadius: RADIUS.control, boxShadow: FLOAT, paddingHorizontal: 20, paddingVertical: 12 },
});
