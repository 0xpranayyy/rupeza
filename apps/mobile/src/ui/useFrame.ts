import { useWindowDimensions } from 'react-native';

export const MAX_FRAME = 430;

/** Usable width. A wide browser window shows the app in a phone-sized column. */
export function useFrame() {
  const { width, height, fontScale } = useWindowDimensions();
  return { width: Math.min(width, MAX_FRAME), height, short: height < 720, fontScale };
}
