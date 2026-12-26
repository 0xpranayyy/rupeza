import { memo } from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

const PATHS = {
  home: 'M4 11.2 12 4l8 7.2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM9.5 15.5c1.4 1.2 3.6 1.2 5 0',
  activity: 'M4 7h10M4 12h16M4 17h7M18 4.5 20.5 7 18 9.5',
  accounts: 'M4 9.5 12 4l8 5.5zM6.5 10v6.5M12 10v6.5M17.5 10v6.5M4 20h16',
  you: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.6 3.8-5.4 7.5-5.4s6.7 1.8 7.5 5.4',
  scan: 'M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5M7.5 12h9',
  back: 'M19 12H5M11 6l-6 6 6 6',
  forward: 'M5 12h14M13 6l6 6-6 6',
  chevron: 'M9.5 6l6 6-6 6',
  close: 'M6 6l12 12M18 6 6 18',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2 20.5 20.5',
  send: 'M20.5 3.5 3.5 10l7 3.5 3.5 7zM10.5 13.5l4.5-4.5',
  at: 'M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM15.5 8.5v4.7c0 3 5 2.6 5-1.2a8.5 8.5 0 1 0-3.6 7',
  check: 'M5 12.5l4.7 4.7L19 7.5',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z',
  eyeOff:
    'M4 4l16 16M9.5 5.9A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.9 3.7M6 7.7A16.5 16.5 0 0 0 2.5 12S6 18.5 12 18.5c1.5 0 2.9-.4 4-1',
  copy: 'M9 9h9a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2zM15 5.5A1.5 1.5 0 0 0 13.5 4H6a2 2 0 0 0-2 2v7.5A1.5 1.5 0 0 0 5.5 15',
  torch: 'M13 3 5.5 13.5H12L11 21l7.5-10.5H12z',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5M20 14v6h-3.5M14 20h.01',
  plus: 'M12 5v14M5 12h14',
  help: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM9.7 9.5a2.4 2.4 0 0 1 4.7.6c0 1.6-2.4 1.9-2.4 3.6M12 16.7h.01',
  lock: 'M6 10.5h12a1.5 1.5 0 0 1 1.5 1.5v6.5A1.5 1.5 0 0 1 18 20H6a1.5 1.5 0 0 1-1.5-1.5V12A1.5 1.5 0 0 1 6 10.5zM8 10.5V8a4 4 0 0 1 8 0v2.5M12 14v2.5',
  phone: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM10.5 17.5h3',
  contrast: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 3.5v17M12 8l5.5-2M12 12.5h8.3M12 17l5-.2',
  backspace: 'M9 5.5h10a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H9L3 12zM11.5 9.5l5 5M16.5 9.5l-5 5',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.3-5.4M20 3.5v4h-4',
  flask: 'M9.5 3.5h5M10.5 3.5v5.7L5 18a1.7 1.7 0 0 0 1.5 2.5h11A1.7 1.7 0 0 0 19 18l-5.5-8.8V3.5M7.5 14.5h9',
  trash: 'M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l1 13.5h9l1-13.5M10.5 10.5v5.5M13.5 10.5v5.5',
  star: 'M12 4l2.4 5.1 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.8l5.6-.7z',
  offline:
    'M4 4l16 16M8.5 16a5 5 0 0 1 6 -.3M5 12.5a10 10 0 0 1 4-2.3M13.5 9.8a10 10 0 0 1 5.5 2.7M12 19.5h.01M2.5 9A14 14 0 0 1 7 6.2M11.5 5.1A14 14 0 0 1 21.5 9',
  edit: 'M4 20l1-4.5L16 4.5 19.5 8 8.5 19zM13.5 7l3.5 3.5',
  exit: 'M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 7.5 19.5 12 15 16.5M19 12H9.5',
} as const;

export type IconName = keyof typeof PATHS;

interface IconProps {
  name: IconName;
  color: string;
  size?: number;
  filled?: boolean;
  weight?: number;
}

export const Icon = memo(function Icon({ name, color, size = 24, filled = false, weight = 1.9 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d={PATHS[name]}
        stroke={color}
        strokeWidth={weight}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={filled ? color : 'none'}
      />
    </Svg>
  );
});

/** A tick in a disc: the provider confirmed this name. */
export function VerifiedMark({ color, on, size = 18 }: { color: string; on: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Circle cx={12} cy={12} r={10.5} fill={color} />
      <Path
        d="M7.5 12.3l3 3 6-6.3"
        stroke={on}
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
