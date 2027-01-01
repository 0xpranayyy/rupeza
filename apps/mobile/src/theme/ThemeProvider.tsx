import { createContext, useContext, useMemo, type PropsWithChildren } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import { usePreferences } from '@/data/preferences';
import { noteFor, printOn } from './notes';
import { themes, type Theme } from './tokens';

const styles = StyleSheet.create({ ground: { flex: 1 } });
const ThemeContext = createContext<Theme>(themes.light);

export function ThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const appearance = usePreferences((state) => state.appearance);
  const name = appearance === 'system' ? (system === 'dark' ? 'dark' : 'light') : appearance;
  return (
    <ThemeContext.Provider value={themes[name]}>
      {/* Under everything, so a screen that is slow to draw shows the page's own colour. */}
      <View style={[styles.ground, { backgroundColor: themes[name].background }]}>{children}</View>
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);

/** Everything inside is printed on the note this amount belongs to. No amount leaves the page as it is. */
export function OnNote({ amount, children }: PropsWithChildren<{ amount: number }>) {
  const page = useTheme();
  const theme = useMemo(() => printOn(noteFor(amount), page, page.name), [amount, page]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function AlwaysDark({ children }: PropsWithChildren) {
  return <ThemeContext.Provider value={themes.dark}>{children}</ThemeContext.Provider>;
}
