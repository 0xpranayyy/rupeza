import { Platform, Switch } from 'react-native';
import { haptic } from '@/data/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { BRAND } from '@/theme/tokens';

/** react-native-web names the "on" thumb colour differently. */
const WEB_THUMB = Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : null;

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
      trackColor={{ true: BRAND.marigold, false: theme.muted }}
      thumbColor="#FFFFFF"
      ios_backgroundColor={theme.muted}
      {...WEB_THUMB}
    />
  );
}
