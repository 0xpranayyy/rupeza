import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { mix } from '@/theme/color';
import { BRAND, type Tone } from '@/theme/tokens';

/**
 * Money in motion: bands that sweep through a picture. Flat fills rather than
 * blurs, so they cost one static layer even on a slow phone.
 */
export const Ribbons = memo(function Ribbons({ tone, brand }: { tone: Tone; brand: boolean }) {
  const strong = brand ? mix(BRAND.rani, tone.wash, 0.12) : mix(tone.wash, tone.bright, 0.4);
  const warm = brand ? BRAND.marigold : mix(tone.wash, tone.bright, 0.2);
  const shade = mix(tone.wash, tone.deep, 0.16);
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
