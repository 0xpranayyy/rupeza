import { Platform, Switch } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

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
      onValueChange={onChange}
      accessibilityLabel={label}
      trackColor={{ true: theme.scenes.leaf.deep, false: theme.line }}
      thumbColor="#FFFFFF"
      ios_backgroundColor={theme.line}
      {...WEB_THUMB}
    />
  );
}
