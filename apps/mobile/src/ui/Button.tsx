import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { BRAND, RADIUS, TOUCH } from '@/theme/tokens';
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
    primary: { fill: BRAND.marigold, text: BRAND.ink },
    quiet: { fill: theme.soft, text: theme.ink },
    danger: { fill: theme.soft, text: theme.negative },
  }[kind];
  const off = disabled || loading;
  return (
    <Press
      onPress={onPress}
      disabled={off}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: off ?? false, busy: loading ?? false }}
      style={[styles.button, { backgroundColor: colors.fill, opacity: disabled && !loading ? 0.4 : 1 }, style]}
    >
      {loading ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <View style={styles.content}>
          {icon ? <Icon name={icon} color={colors.text} size={23} /> : null}
          <Text variant="strong" color={colors.text} align="center" style={styles.label}>
            {label}
          </Text>
        </View>
      )}
    </Press>
  );
}

interface IconButtonProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  /** Left out, the icon stands alone. */
  fill?: string;
  color?: string;
  size?: number;
  selected?: boolean;
}

export function IconButton({ icon, label, onPress, fill, color, size = TOUCH, selected }: IconButtonProps) {
  const theme = useTheme();
  return (
    <Press
      onPress={onPress}
      give={0.92}
      hitSlop={6}
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={[styles.icon, { width: size, height: size, backgroundColor: fill }]}
    >
      <Icon name={icon} color={color ?? theme.ink} size={size < TOUCH ? 20 : 26} />
    </Press>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 58,
    borderRadius: RADIUS.control,
    borderCurve: 'continuous',
    paddingHorizontal: 20,
    paddingVertical: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { flexShrink: 1 },
  icon: { borderRadius: RADIUS.control, alignItems: 'center', justifyContent: 'center' },
});
