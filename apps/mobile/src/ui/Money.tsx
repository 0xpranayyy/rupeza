import { formatPaise, type Paise } from '@rupeza/core';
import { GUTTER } from '@/theme/tokens';
import { FONT, Text } from './Text';
import { useFrame } from './useFrame';
import { speak } from '@/i18n';

/** Widths in Anek Medium as a share of the type size, so an amount is sized to fit before it is drawn. */
const WIDTH: Record<string, number> = { ',': 0.2, '.': 0.2, '1': 0.35 };
const TIGHT = 0.045;

/** The largest size, up to `max`, at which an amount fits on one line. An amount is never cut off. */
export function fitAmount(text: string, width: number, max: number): number {
  const ems = [...text].reduce((sum, char) => sum + (WIDTH[char] ?? 0.58) - TIGHT, 0);
  return Math.min(max, Math.floor(width / Math.max(ems, 1)));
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
        fontFamily: FONT.medium,
        fontSize: size,
        lineHeight: max * 1.08,
        letterSpacing: -size * TIGHT,
      }}
    >
      {shown}
    </Text>
  );
}
