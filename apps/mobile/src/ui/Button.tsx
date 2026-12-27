import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { TOUCH } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Press } from './Press';
import { Text } from './Text';

interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'quiet' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  hint?: string;
}

export function Button({ label, onPress, kind = 'primary', icon, loading, disabled, style, hint }: ButtonProps) {
  const theme = useTheme();
  const colors = {
    primary: { fill: theme.solid, text: theme.background, edge: 'transparent' },
    quiet: { fill: [theme.lit, theme.surface] as const, text: theme.ink, edge: theme.edge },
    danger: { fill: [theme.lit, theme.surface] as const, text: theme.negative, edge: theme.edge },
  }[kind];
  const off = disabled || loading;
  return (
    <Press
      onPress={onPress}
      disabled={off}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: off ?? false, busy: loading ?? false }}
      style={[styles.button, { borderColor: colors.edge, opacity: disabled && !loading ? 0.36 : 1 }, style]}
    >
      <LinearGradient colors={colors.fill} style={StyleSheet.absoluteFill} />
      {loading ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <View style={styles.content}>
          {icon ? <Icon name={icon} color={colors.text} size={21} weight={2} /> : null}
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
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: fill ?? theme.surface,
          borderColor: fill ? 'transparent' : theme.edge,
        },
      ]}
    >
      <Icon name={icon} color={color ?? theme.ink} size={size * 0.46} weight={2} />
    </Press>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 58,
    borderRadius: 29,
    overflow: 'hidden',
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingVertical: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { flexShrink: 1 },
  round: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
