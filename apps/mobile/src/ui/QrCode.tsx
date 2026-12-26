import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { create } from 'qrcode/lib/core/qrcode';

/** Always dark on white with a quiet zone, in both themes, because scanners need it. */
export const QrCode = memo(function QrCode({ value, size, label }: { value: string; size: number; label: string }) {
  const { path, count } = useMemo(() => {
    const { modules } = create(value, { errorCorrectionLevel: 'M' });
    let d = '';
    for (let row = 0; row < modules.size; row++)
      for (let col = 0; col < modules.size; col++) if (modules.get(row, col)) d += `M${col} ${row}h1v1h-1z`;
    return { path: d, count: modules.size };
  }, [value]);
  return (
    <View
      style={[styles.plate, { width: size, height: size }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      <Svg width={size} height={size} viewBox={`-3 -3 ${count + 6} ${count + 6}`}>
        <Path d={path} fill="#151514" />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({ plate: { backgroundColor: '#FFFFFF', borderRadius: 26, overflow: 'hidden' } });
