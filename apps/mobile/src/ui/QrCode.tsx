import { Fragment, memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { create } from 'qrcode/lib/core/qrcode';

/** Always dark on white with a quiet zone, in both themes, because scanners need it. */
export const QrCode = memo(function QrCode({ value, size, label }: { value: string; size: number; label: string }) {
  const { path, count } = useMemo(() => {
    const { modules } = create(value, { errorCorrectionLevel: 'M' });
    let d = '';
    const last = modules.size - 7;
    const finder = (row: number, col: number) => (row < 7 && (col < 7 || col >= last)) || (row >= last && col < 7);
    for (let row = 0; row < modules.size; row++)
      for (let col = 0; col < modules.size; col++) {
        if (finder(row, col) || !modules.get(row, col)) continue;
        // One path per run, so no hairlines show between neighbours.
        let run = 1;
        while (col + run < modules.size && modules.get(row, col + run) && !finder(row, col + run)) run++;
        d += `M${col} ${row}h${run}v1h-${run}z`;
        col += run;
      }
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
        {[
          [0, 0],
          [count - 7, 0],
          [0, count - 7],
        ].map(([x = 0, y = 0]) => (
          <Fragment key={`${x}-${y}`}>
            <Rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={1.7} stroke="#151514" strokeWidth={1} fill="none" />
            <Rect x={x + 2} y={y + 2} width={3} height={3} rx={0.9} fill="#151514" />
          </Fragment>
        ))}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({ plate: { backgroundColor: '#FFFFFF', borderRadius: 26, overflow: 'hidden' } });
