import { StyleSheet, View } from 'react-native';
import { haptic } from '@/data/haptics';
import type { Scene } from '@/theme/tokens';
import { Icon } from './Icon';
import { Press } from './Press';
import { Text } from './Text';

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
  scene,
  compact,
  onKey,
  onClear,
}: {
  scene: Scene;
  compact?: boolean;
  onKey: (key: Key) => void;
  onClear: () => void;
}) {
  return (
    <View style={styles.pad}>
      {KEYS.map((key) => (
        <Press
          key={key}
          give={0.93}
          onPressIn={haptic.tap}
          onPress={() => onKey(key)}
          onLongPress={key === 'back' ? onClear : undefined}
          accessibilityLabel={key === 'back' ? 'Delete' : key === '.' ? 'Decimal point' : key}
          accessibilityRole="button"
          style={[
            styles.key,
            compact && styles.compact,
            { backgroundColor: key === '.' || key === 'back' ? 'transparent' : scene.raised },
          ]}
        >
          {key === 'back' ? (
            <Icon name="backspace" color={scene.onDeep} size={27} />
          ) : (
            <Text variant="heading" color={scene.onDeep} maxFontSizeMultiplier={1.15} style={styles.digit}>
              {key}
            </Text>
          )}
        </Press>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  key: { width: '32%', height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  compact: { height: 48 },
  digit: { fontSize: 26, lineHeight: 32 },
});
