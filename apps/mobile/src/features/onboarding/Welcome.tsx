import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { paise } from '@rupeza/core';
import type { RootScreen } from '@/app/navigation';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, LINE } from '@/theme/tokens';
import { TestBadge, Verified } from '@/ui/Bits';
import { Wordmark } from '@/ui/Brand';
import { Button } from '@/ui/Button';
import { Hang } from '@/ui/Hang';
import { Icon } from '@/ui/Icon';
import type { LineState } from '@/ui/Line';
import { Money } from '@/ui/Money';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';

function Ends({ from, to }: { from: string; to: string }) {
  return (
    <View style={styles.ends}>
      <Text variant="strong" muted>
        {from}
      </Text>
      <Text variant="strong">{to}</Text>
    </View>
  );
}

function Checked() {
  return (
    <View style={styles.checked}>
      <Text variant="title">Meghdoot Chai</Text>
      <Verified />
    </View>
  );
}

/** Each page shows the thing it promises, drawn with the same line the app pays with. */
const PAGES: readonly { title: string; body: string; line: LineState; above: ReactNode; below: ReactNode }[] = [
  {
    title: 'Money in motion',
    body: 'One line from you to them. Scan, pay and get on with your day.',
    line: 'paid',
    above: <Ends from="You" to="Meghdoot Chai" />,
    below: <Money amount={paise(3000)} />,
  },
  {
    title: 'Know who you’re paying',
    body: 'You see the name on their account before you pay, not just the name on the sticker.',
    line: 'start',
    above: <Ends from="You" to="" />,
    below: <Checked />,
  },
  {
    title: 'Your PIN stays with your bank',
    body: 'Rupeza never sees it, stores it or asks you for it.',
    line: 'start',
    above: <Ends from="You" to="Your bank" />,
    below: null,
  },
];

export function Welcome({ navigation }: RootScreen<'Welcome'>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useFrame();
  const [page, setPage] = useState(0);
  const [begun, setBegun] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setBegun(true), 500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={[styles.fill, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.name === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
        <Wordmark color={theme.ink} />
        <TestBadge />
      </View>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(event) => {
          const next = Math.round(event.nativeEvent.contentOffset.x / width);
          if (next !== page && PAGES[next]) setPage(next);
        }}
        style={styles.fill}
      >
        {PAGES.map((slide, index) => (
          <View key={slide.title} style={[styles.slide, { width }]}>
            <View style={styles.scene} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Hang state={begun && index <= page ? slide.line : 'start'} above={slide.above}>
                {slide.below ?? <Icon name="lock" color={theme.ink} size={92} />}
              </Hang>
            </View>
            <View style={styles.words}>
              <Text variant="title">{slide.title}</Text>
              <Text muted>{slide.body}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 16) + 4 }]}>
        <View style={styles.dots} accessible accessibilityLabel={`Page ${page + 1} of ${PAGES.length}`}>
          {PAGES.map((slide, index) => (
            <View
              key={slide.title}
              style={[styles.dot, { backgroundColor: index === page ? theme.ink : theme.rule }]}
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
  },
  slide: { flex: 1 },
  scene: { flex: 1, justifyContent: 'center' },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  checked: { gap: 4, paddingTop: 6, minHeight: 96 },
  words: { paddingHorizontal: GUTTER, gap: 8, minHeight: 150 },
  bottom: { paddingHorizontal: GUTTER, gap: 22 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 28, height: LINE.small },
});
