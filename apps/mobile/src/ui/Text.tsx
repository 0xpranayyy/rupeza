import type { ReactNode } from 'react';
import {
  StyleSheet,
  Text as NativeText,
  useWindowDimensions,
  type TextProps as NativeTextProps,
  type TextStyle,
} from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/** Anek is one family across Indian scripts, so Hindi and English sit together. */
export const FONT = {
  regular: 'AnekLatin_400Regular',
  medium: 'AnekLatin_500Medium',
  semibold: 'AnekLatin_600SemiBold',
  /** Wide figures, for amounts only: it holds no letters. */
  numerals: 'RupezaNumerals',
} as const;

const DEVANAGARI = /[\u0900-\u097F]/;
const readable = (node: ReactNode): string =>
  typeof node === 'string' ? node : Array.isArray(node) ? node.map(readable).join('') : '';

/** The matching Anek for what is written. Chosen by script, so a Hindi note reads well in English too. */
export const fontFor = (text: string, font: string = FONT.regular): string =>
  DEVANAGARI.test(text) ? font.replace('AnekLatin', 'AnekDevanagari') : font;

/** Hindi has marks above and below its headline. It needs taller lines, and letters that stay joined. */
function forScript(children: ReactNode, style: TextStyle): TextStyle | null {
  if (!DEVANAGARI.test(readable(children))) return null;
  const size = style.fontSize ?? VARIANTS.body.fontSize;
  return {
    fontFamily: fontFor('अ', style.fontFamily),
    lineHeight: Math.max(style.lineHeight ?? 0, Math.round(size * 1.5)),
    letterSpacing: 0,
    // This cut reserves more room below its letters, so it would sit high beside English.
    top: Math.round(size * 0.15),
  };
}

const VARIANTS = {
  title: { fontFamily: FONT.medium, fontSize: 32, lineHeight: 37, letterSpacing: -0.8 },
  heading: { fontFamily: FONT.medium, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  strong: { fontFamily: FONT.medium, fontSize: 17.5, lineHeight: 23, letterSpacing: -0.1 },
  body: { fontFamily: FONT.regular, fontSize: 17.5, lineHeight: 25, letterSpacing: -0.1 },
  small: { fontFamily: FONT.regular, fontSize: 15.5, lineHeight: 21 },
} satisfies Record<string, TextStyle>;

export interface TextProps extends NativeTextProps {
  variant?: keyof typeof VARIANTS;
  color?: string;
  muted?: boolean;
  align?: 'left' | 'center' | 'right';
  /** Fixed-width figures, for amounts that line up or change in place. */
  figures?: boolean;
}

/**
 * Text sized for the reader's own setting, up to a limit. Android applies that limit to letters and not
 * to the space between lines, which pushed large text out of place, so both are worked out here.
 */
function enlarge(style: TextStyle, scale: number): TextStyle {
  const grow = (value?: number) => (value === undefined ? undefined : value * scale);
  return {
    fontSize: grow(style.fontSize),
    lineHeight: grow(style.lineHeight),
    letterSpacing: grow(style.letterSpacing),
  };
}

export function Text({
  variant = 'body',
  color,
  muted,
  align,
  figures,
  style,
  maxFontSizeMultiplier = variant === 'title' ? 1.35 : 1.8,
  ...rest
}: TextProps) {
  const { fontScale } = useWindowDimensions();
  const theme = useTheme();
  const base = StyleSheet.flatten([
    VARIANTS[variant],
    { color: color ?? (muted ? theme.muted : theme.ink), textAlign: align },
    figures && { fontVariant: ['tabular-nums' as const] },
    style,
  ]) as TextStyle;
  const sized = { ...base, ...forScript(rest.children, base) };
  return (
    <NativeText
      allowFontScaling={false}
      accessibilityRole={variant === 'title' || variant === 'heading' ? 'header' : undefined}
      {...rest}
      style={[sized, enlarge(sized, Math.min(fontScale, maxFontSizeMultiplier ?? fontScale))]}
    />
  );
}
