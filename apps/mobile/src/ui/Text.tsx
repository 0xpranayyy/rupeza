import { Text as NativeText, type TextProps as NativeTextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

export const FONT = {
  regular: 'AnekLatin_400Regular',
  medium: 'AnekLatin_500Medium',
  semibold: 'AnekLatin_600SemiBold',
} as const;

/** Quiet weights throughout. Size and grey do the ranking, not boldness. */
const VARIANTS = {
  poster: { fontFamily: FONT.semibold, fontSize: 58, lineHeight: 62, letterSpacing: -1.9 },
  display: { fontFamily: FONT.semibold, fontSize: 38, lineHeight: 42, letterSpacing: -1 },
  title: { fontFamily: FONT.semibold, fontSize: 29, lineHeight: 34, letterSpacing: -0.6 },
  heading: { fontFamily: FONT.semibold, fontSize: 21, lineHeight: 26, letterSpacing: -0.3 },
  body: { fontFamily: FONT.regular, fontSize: 17, lineHeight: 24 },
  strong: { fontFamily: FONT.medium, fontSize: 17.5, lineHeight: 23, letterSpacing: -0.1 },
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

export function Text({ variant = 'body', color, muted, align, figures, style, ...rest }: TextProps) {
  const theme = useTheme();
  const large = variant === 'poster' || variant === 'display' || variant === 'title';
  return (
    <NativeText
      maxFontSizeMultiplier={large ? 1.35 : 1.8}
      accessibilityRole={large || variant === 'heading' ? 'header' : undefined}
      {...rest}
      style={[
        VARIANTS[variant],
        { color: color ?? (muted ? theme.muted : theme.ink), textAlign: align },
        figures && { fontVariant: ['tabular-nums'] },
        style,
      ]}
    />
  );
}
