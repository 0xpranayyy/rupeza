import { Text as NativeText, type TextProps as NativeTextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

export const FONT = {
  medium: 'AnekLatin_500Medium',
  semibold: 'AnekLatin_600SemiBold',
  bold: 'AnekLatin_700Bold',
  extrabold: 'AnekLatin_800ExtraBold',
} as const;

const VARIANTS = {
  poster: { fontFamily: FONT.extrabold, fontSize: 56, lineHeight: 52, letterSpacing: -2.2 },
  display: { fontFamily: FONT.bold, fontSize: 40, lineHeight: 42, letterSpacing: -1 },
  title: { fontFamily: FONT.bold, fontSize: 30, lineHeight: 34, letterSpacing: -0.6 },
  heading: { fontFamily: FONT.bold, fontSize: 21, lineHeight: 26, letterSpacing: -0.3 },
  body: { fontFamily: FONT.medium, fontSize: 17, lineHeight: 24 },
  strong: { fontFamily: FONT.semibold, fontSize: 17, lineHeight: 22, letterSpacing: -0.1 },
  small: { fontFamily: FONT.medium, fontSize: 15, lineHeight: 20 },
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
