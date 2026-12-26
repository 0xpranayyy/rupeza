import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { mix } from '@/theme/color';
import { BRAND, type Scene } from '@/theme/tokens';

/**
 * Money in motion: bands that sweep through a scene. Flat fills rather than
 * blurs, so they cost one static layer even on a slow phone.
 */
export const Ribbons = memo(function Ribbons({ scene, brand }: { scene: Scene; brand: boolean }) {
  const strong = brand ? mix(BRAND.rani, scene.wash, 0.12) : mix(scene.wash, scene.bright, 0.42);
  const warm = brand ? BRAND.marigold : mix(scene.wash, scene.bright, 0.2);
  const shade = mix(scene.wash, scene.deep, 0.16);
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      viewBox="0 0 390 844"
      preserveAspectRatio="none"
      accessible={false}
    >
      <Path d="M-10 250C90 120 180 330 400 60V190C210 420 110 220 -10 372z" fill={strong} />
      <Path d="M-10 372C110 220 210 420 400 190V262C230 470 120 300 -10 452z" fill={warm} />
      <Path d="M-10 452C120 300 230 470 400 262V330C250 520 130 390 -10 540z" fill={shade} />
    </Svg>
  );
});
