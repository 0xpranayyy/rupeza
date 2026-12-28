import { useEffect, useState, type PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, RADIUS } from '@/theme/tokens';
import { Button } from './Button';
import { Text } from './Text';
import { t } from '@/i18n';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  body?: string;
}

export function Sheet({ visible, onClose, title, body, children }: PropsWithChildren<SheetProps>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const shown = useSharedValue(0);
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    shown.value = withTiming(
      visible ? 1 : 0,
      { duration: still ? 0 : visible ? 280 : 180, easing: Easing.out(Easing.cubic) },
      (finished) => {
        if (finished && !visible) scheduleOnRN(setMounted, false);
      },
    );
  }, [visible, shown, still]);

  const veil = useAnimatedStyle(() => ({ opacity: shown.value }));
  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - shown.value) * 420 }] }));

  if (!mounted) return null;
  return (
    <Modal
      transparent
      visible
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <GestureHandlerRootView style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.veil, veil]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} />
        </Animated.View>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.holder}
          pointerEvents="box-none"
        >
          <Animated.View
            accessibilityViewIsModal
            style={[
              styles.panel,
              {
                backgroundColor: theme.background,
                borderColor: theme.name === 'dark' ? theme.rule : theme.background,
                paddingBottom: Math.max(insets.bottom, 18) + 6,
              },
              panel,
            ]}
          >
            <View style={[styles.grip, { backgroundColor: theme.rule }]} />
            <Text variant="heading">{title}</Text>
            {body ? <Text muted>{body}</Text> : null}
            <View style={styles.content}>{children}</View>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

interface ConfirmProps extends SheetProps {
  action: string;
  onConfirm: () => void;
  danger?: boolean;
  loading?: boolean;
  cancel?: string;
  /** When declining should do something other than close. */
  onCancel?: () => void;
}

export function Confirm({
  action,
  onConfirm,
  danger,
  loading,
  cancel = t('Not now'),
  onCancel,
  ...sheet
}: ConfirmProps) {
  return (
    <Sheet {...sheet}>
      <Button label={action} onPress={onConfirm} kind={danger ? 'danger' : 'primary'} loading={loading} />
      <Button label={cancel} onPress={onCancel ?? sheet.onClose} kind="quiet" disabled={loading} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  veil: { backgroundColor: 'rgba(10,9,6,0.6)' },
  holder: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  panel: {
    width: '100%',
    maxWidth: 430,
    borderTopLeftRadius: RADIUS.sheet,
    borderTopRightRadius: RADIUS.sheet,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: GUTTER,
    paddingTop: 12,
    gap: 6,
  },
  grip: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: 18 },
  content: { gap: 10, paddingTop: 16 },
});
