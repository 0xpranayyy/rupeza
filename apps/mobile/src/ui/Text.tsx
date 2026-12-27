import { Text as NativeText, type TextProps as NativeTextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/** Anek is drawn for Indian scripts first, so Hindi can join it later in the same family. */
export const FONT = {
  regular: 'AnekLatin_400Regular',
  medium: 'AnekLatin_500Medium',
  semibold: 'AnekLatin_600SemiBold',
} as const;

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

export function Text({ variant = 'body', color, muted, align, figures, style, ...rest }: TextProps) {
  const theme = useTheme();
  return (
    <NativeText
      maxFontSizeMultiplier={variant === 'title' ? 1.35 : 1.8}
      accessibilityRole={variant === 'title' || variant === 'heading' ? 'header' : undefined}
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
