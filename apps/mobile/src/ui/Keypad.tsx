import { StyleSheet, View } from 'react-native';
import { haptic } from '@/data/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { RADIUS } from '@/theme/tokens';
import { Icon } from './Icon';
import { Press } from './Press';
import { FONT, Text } from './Text';
import { t } from '@/i18n';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const;
type Key = (typeof KEYS)[number];

/** Applies one key to an amount being typed, refusing anything that would not be valid rupees. */
export function typeAmount(current: string, key: Key): string {
  if (key === 'back') return current.slice(0, -1);
  if (key === '.') return current.includes('.') ? current : `${current || '0'}.`;
  const next = current === '0' ? key : current + key;
  return /^\d{0,6}(\.\d{0,2})?$/.test(next) ? next : current;
}

export function Keypad({
  compact,
  onKey,
  onClear,
}: {
  compact?: boolean;
  onKey: (key: Key) => void;
  onClear: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.pad}>
      {KEYS.map((key) => (
        <Press
          key={key}
          give={0.93}
          quiet
          onPressIn={haptic.key}
          onPress={() => onKey(key)}
          onLongPress={
            key === 'back'
              ? () => {
                  haptic.armed();
                  onClear();
                }
              : undefined
          }
          accessibilityLabel={key === 'back' ? t('Delete') : key === '.' ? t('Decimal point') : key}
          accessibilityRole="button"
          style={[styles.key, compact && styles.compact]}
        >
          {key === 'back' ? (
            <Icon name="backspace" color={theme.ink} size={27} />
          ) : (
            <Text variant="heading" color={theme.ink} maxFontSizeMultiplier={1.15} style={styles.digit}>
              {key}
            </Text>
          )}
        </Press>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 2 },
  key: { width: '32%', height: 58, borderRadius: RADIUS.control, alignItems: 'center', justifyContent: 'center' },
  compact: { height: 47 },
  digit: { fontFamily: FONT.medium, fontSize: 29, lineHeight: 38, letterSpacing: 0 },
});
