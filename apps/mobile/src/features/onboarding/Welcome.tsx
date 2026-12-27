import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootScreen } from '@/app/navigation';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Art, type ART } from '@/ui/Art';
import { TestBadge } from '@/ui/Bits';
import { Wordmark } from '@/ui/Brand';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';

const SLIDES: readonly { art: keyof typeof ART; title: string; body: string }[] = [
  { art: 'hero', title: 'Money in motion', body: 'Scan, pay and get on with your day.' },
  {
    art: 'payee',
    title: 'Know who you’re paying',
    body: 'You see the name on their account before you pay, not just the name on the sticker.',
  },
  {
    art: 'lock',
    title: 'Your PIN stays with your bank',
    body: 'Rupeza never sees it, stores it or asks you for it.',
  },
];

export function Welcome({ navigation }: RootScreen<'Welcome'>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height, short } = useFrame();
  const [page, setPage] = useState(0);

  return (
    <View style={[styles.fill, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.name === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
        <Wordmark height={21} color={theme.ink} />
        <TestBadge />
      </View>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(event) => {
          const next = Math.round(event.nativeEvent.contentOffset.x / width);
          if (next !== page && SLIDES[next]) setPage(next);
        }}
        style={styles.fill}
      >
        {SLIDES.map((slide) => (
          <View key={slide.title} style={[styles.slide, { width }]}>
            <View style={styles.scene}>
              <Art name={slide.art} style={{ width, height: Math.min(width * 1.15, height * 0.52) }} cover />
            </View>
            <View style={[styles.words, { minHeight: short ? 140 : 164 }]}>
              <Text variant="display" align="center">
                {slide.title}
              </Text>
              <Text muted align="center">
                {slide.body}
              </Text>
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 16) + 6 }]}>
        <View style={styles.dots} accessible accessibilityLabel={`Page ${page + 1} of ${SLIDES.length}`}>
          {SLIDES.map((slide, index) => (
            <View
              key={slide.title}
              style={[
                styles.dot,
                { backgroundColor: index === page ? theme.ink : theme.line, width: index === page ? 22 : 7 },
              ]}
            />
          ))}
        </View>
        <Button label="Get started" onPress={() => navigation.navigate('Phone')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: GUTTER,
    paddingBottom: 8,
  },
  slide: { flex: 1 },
  scene: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  words: { paddingHorizontal: GUTTER + 14, paddingTop: 12, gap: 10 },
  bottom: { paddingHorizontal: GUTTER, gap: 22, paddingTop: 8 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingHorizontal: 4 },
  dot: { height: 7, borderRadius: 4 },
});
