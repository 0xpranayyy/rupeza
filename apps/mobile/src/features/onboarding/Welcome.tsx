import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootScreen } from '@/app/navigation';
import { Picture, type PictureName } from '@/art/Scenes';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, type ToneName } from '@/theme/tokens';
import { TestBadge } from '@/ui/Bits';
import { Wordmark } from '@/ui/Brand';
import { Button } from '@/ui/Button';
import { SceneBackdrop } from '@/ui/Page';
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
  const scene = theme.scenes[SLIDES[page]!.tone];

  return (
    <View style={[styles.fill, { backgroundColor: scene.deep }]}>
      <StatusBar style="dark" />
      <Animated.View key={page} entering={FadeIn.duration(320)} style={StyleSheet.absoluteFill}>
        <SceneBackdrop
          scene={scene}
          stops={short ? [0, 0.36, 0.5, 1] : [0, 0.4, 0.55, 1]}
          ribbons={page === 0 ? 'brand' : 'tonal'}
        />
      </Animated.View>
      <View style={[styles.top, { paddingTop: insets.top + 18 }]}>
        <Wordmark height={25} color={scene.onWash} />
        <TestBadge scene={scene} />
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
            <View style={styles.picture}>
              <Picture name={slide.picture} width={Math.min(width - 28, height * 0.48)} />
            </View>
            <View style={[styles.words, { minHeight: height * 0.3 }]}>
              <Text variant="poster" color={scene.onDeep}>
                {slide.title}
              </Text>
              <Text color={scene.bright}>{slide.body}</Text>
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
                { backgroundColor: scene.bright, width: index === page ? 26 : 8, opacity: index === page ? 1 : 0.45 },
              ]}
            />
          ))}
        </View>
        <Button label="Get started" scene={scene} onPress={() => navigation.navigate('Phone')} />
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
    paddingBottom: 6,
  },
  slide: { flex: 1 },
  picture: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  words: { paddingHorizontal: GUTTER, gap: 10 },
  bottom: { paddingHorizontal: GUTTER, gap: 22, paddingTop: 8 },
  dots: { flexDirection: 'row', gap: 6, alignSelf: 'flex-start' },
  dot: { height: 8, borderRadius: 4 },
});
