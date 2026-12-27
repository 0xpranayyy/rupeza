import { formatPaise, speakPaise, type Paise } from '@rupeza/core';
import { StyleSheet } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { FONT, Text } from './Text';

/** A large amount. The rupees carry the weight; the sign and the paise step back. */
export function Money({ amount, size = 54, color }: { amount: Paise; size?: number; color?: string }) {
  const theme = useTheme();
  const [, sign = '', whole = '', paise = ''] = /^(\D*)([\d,]+)(.*)$/.exec(formatPaise(amount)) ?? [];
  const quiet = color ? { color, opacity: 0.6 } : { color: theme.muted };
  return (
    <Text
      variant="poster"
      align="center"
      figures
      numberOfLines={1}
      adjustsFontSizeToFit
      color={color}
      accessibilityLabel={speakPaise(amount)}
      style={{ fontSize: size, lineHeight: size * 1.16, letterSpacing: -size * 0.042 }}
    >
      <Text variant="poster" style={[quiet, styles.sign, { fontSize: size * 0.92, lineHeight: size * 1.16 }]}>
        {sign}
      </Text>
      {whole}
      <Text variant="poster" figures style={[quiet, { fontSize: size, lineHeight: size * 1.16 }]}>
        {paise}
      </Text>
    </Text>
  );
}

const styles = StyleSheet.create({ sign: { fontFamily: FONT.medium, letterSpacing: 1 } });
