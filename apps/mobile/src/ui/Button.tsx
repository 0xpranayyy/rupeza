import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { TOUCH, type Scene } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Press } from './Press';
import { Text } from './Text';

interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'quiet' | 'danger';
  /** Recolours the button for use on a scene's deep end. */
  scene?: Scene;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  hint?: string;
}

export function Button({ label, onPress, kind = 'primary', scene, icon, loading, disabled, style, hint }: ButtonProps) {
  const theme = useTheme();
  const colors = scene
    ? kind === 'primary'
      ? { fill: scene.bright, text: scene.onBright }
      : { fill: scene.raised, text: scene.onDeep }
    : {
        primary: { fill: theme.ink, text: theme.background },
        quiet: { fill: theme.sunken, text: theme.ink },
        danger: { fill: theme.sunken, text: theme.negative },
      }[kind];
  const off = disabled || loading;
  return (
    <Press
      onPress={onPress}
      disabled={off}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: off ?? false, busy: loading ?? false }}
      style={[styles.button, { backgroundColor: colors.fill, opacity: disabled && !loading ? 0.42 : 1 }, style]}
    >
      {loading ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <View style={styles.content}>
          {icon ? <Icon name={icon} color={colors.text} size={22} weight={2.1} /> : null}
          <Text variant="strong" color={colors.text} align="center" style={styles.label}>
            {label}
          </Text>
        </View>
      )}
    </Press>
  );
}

interface RoundButtonProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  fill?: string;
  color?: string;
  size?: number;
  selected?: boolean;
}

export function RoundButton({ icon, label, onPress, fill, color, size = TOUCH, selected }: RoundButtonProps) {
  const theme = useTheme();
  return (
    <Press
      onPress={onPress}
      give={0.92}
      hitSlop={6}
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={[
        styles.round,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: fill ?? theme.sunken },
      ]}
    >
      <Icon name={icon} color={color ?? theme.ink} size={size * 0.46} weight={2.1} />
    </Press>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 58,
    borderRadius: 29,
    paddingHorizontal: 24,
    paddingVertical: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  label: { flexShrink: 1 },
  round: { alignItems: 'center', justifyContent: 'center' },
});
