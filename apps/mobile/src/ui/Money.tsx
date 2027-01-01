import { formatPaise, type Paise } from '@rupeza/core';
import { GUTTER } from '@/theme/tokens';
import { FONT, Text } from './Text';
import { useFrame } from './useFrame';
import { speak } from '@/i18n';

/** Widths as a share of the type size, from `design/note/numerals.py`, so an amount is sized to fit before it is drawn. */
const WIDTH: Record<string, number> = {
  '₹': 0.604,
  '0': 0.683,
  '1': 0.398,
  '2': 0.567,
  '3': 0.592,
  '4': 0.637,
  '5': 0.626,
  '6': 0.653,
  '7': 0.56,
  '8': 0.666,
  '9': 0.653,
  ',': 0.237,
  '.': 0.247,
};
const TIGHT = 0.035;

/** The largest size, up to `max`, at which an amount fits on one line. An amount is never cut off. */
export function fitAmount(text: string, width: number, max: number): number {
  const ems = [...text].reduce((sum, char) => sum + (WIDTH[char] ?? 0.69) - TIGHT, 0);
  // A pixel to spare, because phones round letter spacing in their own ways.
  return Math.min(max, Math.floor((width - 1) / Math.max(ems, 1)));
}

/** The amount, as the largest thing on its screen. `text` shows what is being typed; otherwise it is formatted. */
export function Money({
  amount,
  text,
  max = 96,
  within,
  color,
  align = 'left',
}: {
  amount: Paise;
  text?: string;
  max?: number;
  /** The width it must fit; the screen's own unless given. */
  within?: number;
  color?: string;
  align?: 'left' | 'center';
}) {
  const { width } = useFrame();
  const shown = text ?? formatPaise(amount);
  const size = fitAmount(shown, within ?? width - GUTTER * 2, max);
  return (
    <Text
      numberOfLines={1}
      color={color}
      align={align}
      maxFontSizeMultiplier={1}
      accessibilityRole="text"
      accessibilityLabel={speak(amount)}
      style={{
        fontFamily: FONT.numerals,
        fontSize: size,
        lineHeight: max * 1.08,
        letterSpacing: -size * TIGHT,
      }}
    >
      {shown}
    </Text>
  );
}
