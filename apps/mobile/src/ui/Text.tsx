import { Text as NativeText, type TextProps as NativeTextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

export const FONT = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
} as const;

/** Quiet weights throughout. Size and grey do the ranking, not boldness. */
const VARIANTS = {
  poster: { fontFamily: FONT.semibold, fontSize: 54, lineHeight: 62, letterSpacing: -2.2 },
  display: { fontFamily: FONT.semibold, fontSize: 34, lineHeight: 39, letterSpacing: -1.2 },
  title: { fontFamily: FONT.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.85 },
  heading: { fontFamily: FONT.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.45 },
  body: { fontFamily: FONT.regular, fontSize: 16, lineHeight: 23, letterSpacing: -0.15 },
  strong: { fontFamily: FONT.medium, fontSize: 16.5, lineHeight: 22, letterSpacing: -0.25 },
  small: { fontFamily: FONT.regular, fontSize: 14.5, lineHeight: 20, letterSpacing: -0.1 },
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
