import { formatPaise, speakPaise, type Paise } from '@rupeza/core';
import { GUTTER } from '@/theme/tokens';
import { FONT, Text } from './Text';
import { useFrame } from './useFrame';

/** Widths in Anek Medium as a share of the type size, so an amount is sized to fit before it is drawn. */
const WIDTH: Record<string, number> = { ',': 0.2, '.': 0.2, '1': 0.35 };
const TIGHT = 0.045;

/** The largest size, up to `max`, at which an amount fits on one line. An amount is never cut off. */
export function fitAmount(text: string, width: number, max: number): number {
  const ems = [...text].reduce((sum, char) => sum + (WIDTH[char] ?? 0.58) - TIGHT, 0);
  return Math.min(max, Math.floor(width / Math.max(ems, 1)));
}

/** An amount hanging from the line. `text` shows what is being typed; otherwise it is formatted. */
export function Money({
  amount,
  text,
  max = 96,
  color,
}: {
  amount: Paise;
  text?: string;
  max?: number;
  color?: string;
}) {
  const { width } = useFrame();
  const shown = text ?? formatPaise(amount);
  const size = fitAmount(shown, width - GUTTER * 2, max);
  return (
    <Text
      numberOfLines={1}
      color={color}
      maxFontSizeMultiplier={1}
      accessibilityRole="text"
      accessibilityLabel={speakPaise(amount)}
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
