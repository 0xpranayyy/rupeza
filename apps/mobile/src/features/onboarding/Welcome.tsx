import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootScreen } from '@/app/navigation';
import type { PictureName } from '@/art/Scenes';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, type ToneName } from '@/theme/tokens';
import { Artwork } from '@/ui/Artwork';
import { TestBadge } from '@/ui/Bits';
import { Wordmark } from '@/ui/Brand';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';

const SLIDES: readonly { picture: PictureName; tone: ToneName; title: string; body: string }[] = [
  { picture: 'rickshaw', tone: 'vermilion', title: 'Money in motion', body: 'Scan, pay and get on with your day.' },
  {
    picture: 'standee',
    tone: 'rani',
    title: 'Know who you’re paying',
    body: 'You see the name on their account before you pay, not just the name on the sticker.',
  },
  {
    picture: 'padlock',
    tone: 'sky',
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
        <Wordmark height={23} color={theme.ink} />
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
            <Artwork
              picture={slide.picture}
              tone={slide.tone}
              brand={slide.tone === 'vermilion'}
              width={Math.min(width - 72, height * 0.44)}
              style={styles.picture}
            />
            <View style={[styles.words, { minHeight: short ? 152 : 178 }]}>
              <Text variant="display">{slide.title}</Text>
              <Text muted>{slide.body}</Text>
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
  picture: { flex: 1, marginHorizontal: GUTTER, marginTop: 10 },
  words: { paddingHorizontal: GUTTER + 4, paddingTop: 26, gap: 8 },
  bottom: { paddingHorizontal: GUTTER, gap: 22, paddingTop: 8 },
  dots: { flexDirection: 'row', gap: 6, paddingHorizontal: 4 },
  dot: { height: 7, borderRadius: 4 },
});
