import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { RADIUS, TOUCH } from '@/theme/tokens';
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
    primary: { fill: theme.action, text: theme.onAction, edge: theme.action },
    quiet: { fill: theme.surface, text: theme.ink, edge: theme.rule },
    danger: { fill: theme.surface, text: theme.negative, edge: theme.rule },
  }[kind];
  const off = disabled || loading;
  return (
    <Press
      onPress={onPress}
      disabled={off}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: off ?? false, busy: loading ?? false }}
      style={[
        styles.button,
        { backgroundColor: colors.fill, borderColor: colors.edge, opacity: disabled && !loading ? 0.4 : 1 },
        style,
      ]}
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
  color?: string;
  size?: number;
  selected?: boolean;
  /** Without a ground of its own, for use inside a field. */
  plain?: boolean;
  /** Moves the drawing itself to the screen's margin, where a plain icon would look indented. */
  edge?: boolean;
}

export function IconButton({ icon, label, onPress, color, size = TOUCH, plain, edge, selected }: IconButtonProps) {
  const theme = useTheme();
  return (
    <Press
      onPress={onPress}
      give={0.92}
      hitSlop={6}
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={[
        styles.icon,
        { width: size, height: size, borderRadius: size / 2 },
        edge && styles.edge,
        !plain && { backgroundColor: selected ? theme.ink : theme.surface, borderColor: theme.rule, borderWidth: 1 },
      ]}
    >
      <Icon name={icon} color={color ?? (selected ? theme.background : theme.ink)} size={size < TOUCH ? 20 : 23} />
    </Press>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 60,
    borderWidth: 1,
    borderRadius: RADIUS.control,
    borderCurve: 'continuous',
    paddingHorizontal: 20,
    paddingVertical: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { flexShrink: 1 },
  edge: { marginLeft: -13 },
  icon: { alignItems: 'center', justifyContent: 'center' },
});
