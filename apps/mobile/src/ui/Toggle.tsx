import { Platform, Switch } from 'react-native';
import { haptic } from '@/data/haptics';
import { useTheme } from '@/theme/ThemeProvider';

export function Toggle({
  value,
  onChange,
  label,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  const theme = useTheme();
  return (
    <Switch
      value={value}
      onValueChange={(on) => {
        haptic.tap();
        onChange(on);
      }}
      accessibilityLabel={label}
      trackColor={{ true: theme.action, false: theme.muted }}
      thumbColor={value ? theme.onAction : '#FFFFFF'}
      ios_backgroundColor={theme.muted}
      // react-native-web names the "on" thumb colour differently.
      {...(Platform.OS === 'web' ? { activeThumbColor: theme.onAction } : null)}
    />
  );
}
