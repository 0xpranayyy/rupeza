import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { paise } from '@rupeza/core';
import type { RootScreen } from '@/app/navigation';
import { usePreferences } from '@/data/preferences';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { TestBadge } from '@/ui/Bits';
import { Wordmark } from '@/ui/Brand';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { Press } from '@/ui/Press';
import { Seal } from '@/ui/Seal';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';
import { LANGUAGES, msg, t, useLanguage, type Unsaid } from '@/i18n';

/** Each page shows the thing it promises, inside the same seal the app pays with. */
const PAGES: readonly { title: Unsaid; body: Unsaid; id: string; middle: ReactNode }[] = [
  {
    title: msg('Money in motion'),
    body: msg('Scan, pay and get on with your day.'),
    id: 'meghdoot.chai@rupezatest',
    middle: <Money amount={paise(3000)} max={62} within={150} align="center" />,
  },
  {
    title: msg('Know who you’re paying'),
    body: msg('You see the name on their account before you pay, and everyone has a seal of their own.'),
    id: 'tara@rupezatest',
    middle: (
      <Text variant="heading" align="center" maxFontSizeMultiplier={1.1}>
        Tara Kulkarni
      </Text>
    ),
  },
  {
    title: msg('Your PIN stays with your bank'),
    body: msg('Rupeza never sees it, stores it or asks you for it.'),
    id: 'noor@rupezatest',
    middle: <Lock />,
  },
];

function Lock() {
  return <Icon name="lock" color={useTheme().ink} size={64} />;
}

export function Welcome({ navigation }: RootScreen<'Welcome'>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useFrame();
  const size = Math.min(width - 24, height * 0.44, 372);
  const { setLanguage } = usePreferences();
  const spoken = useLanguage();
  const other = LANGUAGES.find((entry) => entry.value !== spoken)!;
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
        <View style={styles.corner}>
          <Press
            onPress={() => setLanguage(other.value)}
            hitSlop={12}
            accessibilityLabel={other.name}
            accessibilityLanguage={other.value}
          >
            <Text variant="strong">{other.name}</Text>
          </Press>
          <TestBadge />
        </View>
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
          <View key={slide.id} style={[styles.slide, { width }]}>
            <View style={styles.scene} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Seal id={slide.id} size={size} state={begun && index <= page ? 'paid' : 'waiting'}>
                {slide.middle}
              </Seal>
            </View>
            <View style={styles.words}>
              <Text variant="title" align="center">
                {t(slide.title)}
              </Text>
              <Text muted align="center">
                {t(slide.body)}
              </Text>
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 16) + 4 }]}>
        <View
          style={styles.dots}
          accessible
          accessibilityLabel={t('Page {page} of {total}', { page: page + 1, total: PAGES.length })}
        >
          {PAGES.map((slide, index) => (
            <View
              key={slide.id}
              style={[
                styles.dot,
                { backgroundColor: index === page ? theme.ink : theme.muted, opacity: index === page ? 1 : 0.4 },
              ]}
            />
          ))}
        </View>
        <Button label={t('Get started')} onPress={() => navigation.navigate('Phone')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  corner: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  fill: { flex: 1 },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: GUTTER,
  },
  slide: { flex: 1 },
  scene: { flex: 1, justifyContent: 'center' },
  words: { paddingHorizontal: GUTTER, gap: 8, minHeight: 140 },
  bottom: { paddingHorizontal: GUTTER, gap: 22 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
