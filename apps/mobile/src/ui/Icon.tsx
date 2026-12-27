import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';
import { FILLED, OUTLINE } from './iconPaths';

export type IconName = keyof typeof OUTLINE;
type FilledName = keyof typeof FILLED;

type IconProps = { color: string; size?: number } & (
  { name: IconName; filled?: false } | { name: FilledName; filled: true }
);

export const Icon = memo(function Icon({ name, color, size = 24, filled }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256" accessible={false}>
      <Path d={filled ? FILLED[name as FilledName] : OUTLINE[name as IconName]} fill={color} />
    </Svg>
  );
});
