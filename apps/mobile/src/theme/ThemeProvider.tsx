import { createContext, useContext, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';
import { usePreferences } from '@/data/preferences';
import { themes, type Theme } from './tokens';

const ThemeContext = createContext<Theme>(themes.light);

export function ThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const appearance = usePreferences((state) => state.appearance);
  const name = appearance === 'system' ? (system === 'dark' ? 'dark' : 'light') : appearance;
  return <ThemeContext.Provider value={themes[name]}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

export function AlwaysDark({ children }: PropsWithChildren) {
  return <ThemeContext.Provider value={themes.dark}>{children}</ThemeContext.Provider>;
}
