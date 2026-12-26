import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import type { PropsWithChildren, ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsOffline } from '@/data/network';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, type Scene } from '@/theme/tokens';
import { TestBadge } from './Bits';
import { RoundButton } from './Button';
import { Icon } from './Icon';
import { Ribbons } from './Ribbons';
import { Text } from './Text';

type Stops = readonly [number, number, number, number];

interface HeaderProps {
  scene?: Scene;
  back?: 'back' | 'close' | 'none';
  onBack?: () => void;
}

export function Header({ scene, back = 'back', onBack }: HeaderProps) {
  const theme = useTheme();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      {back === 'none' ? (
        <View />
      ) : (
        <RoundButton
          icon={back}
          label={back === 'close' ? 'Close' : 'Back'}
          onPress={onBack ?? (() => navigation.canGoBack() && navigation.goBack())}
          fill={scene ? 'rgba(255,255,255,0.34)' : theme.sunken}
          color={scene ? scene.onWash : theme.ink}
        />
      )}
      <TestBadge scene={scene} />
    </View>
  );
}

export function OfflineBar() {
  const theme = useTheme();
  if (!useIsOffline()) return null;
  return (
    <View style={[styles.offline, { backgroundColor: theme.ink }]} accessibilityRole="alert">
      <Icon name="offline" color={theme.background} size={20} />
      <Text variant="small" color={theme.background} style={styles.offlineText}>
        You’re offline. Payments will work once you’re connected.
      </Text>
    </View>
  );
}

interface PageProps extends HeaderProps {
  title?: string;
  intro?: string;
  footer?: ReactNode;
  /** Set when the child is itself a list that scrolls. */
  fixed?: boolean;
}

export function Page({ title, intro, footer, fixed, children, ...header }: PropsWithChildren<PageProps>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const top = title ? (
    <View style={styles.titles}>
      <Text variant="title">{title}</Text>
      {intro ? <Text muted>{intro}</Text> : null}
    </View>
  ) : null;
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.fill, { backgroundColor: theme.background }]}
    >
      <StatusBar style={theme.name === 'dark' ? 'light' : 'dark'} />
      <Header {...header} />
      <OfflineBar />
      {fixed ? (
        <View style={styles.fill}>
          {top}
          {children}
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: footer ? 24 : insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {top}
          {children}
        </ScrollView>
      )}
      {footer ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 4 }]}>{footer}</View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

/** One hue, light where the picture sits and deep where the words and controls do. */
export function SceneBackdrop({
  scene,
  stops = [0, 0.4, 0.66, 1],
  ribbons,
}: {
  scene: Scene;
  stops?: Stops;
  ribbons?: 'brand' | 'tonal';
}) {
  const clear = `${scene.deep}00`;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: scene.wash }]} pointerEvents="none">
      {ribbons ? <Ribbons scene={scene} brand={ribbons === 'brand'} /> : null}
      <LinearGradient
        colors={[clear, clear, scene.deep, scene.deep]}
        locations={stops}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

interface ScenePageProps extends HeaderProps {
  scene: Scene;
  stops?: Stops;
  footer?: ReactNode;
  backdrop?: ReactNode;
}

export function ScenePage({ scene, stops, footer, backdrop, children, ...header }: PropsWithChildren<ScenePageProps>) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.fill, { backgroundColor: scene.deep }]}
    >
      <StatusBar style="dark" />
      {backdrop ?? <SceneBackdrop scene={scene} stops={stops} ribbons="tonal" />}
      <Header scene={scene} {...header} />
      <OfflineBar />
      <ScrollView
        contentContainerStyle={styles.sceneScroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {children}
      </ScrollView>
      {footer ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 4 }]}>{footer}</View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: GUTTER - 4,
    paddingBottom: 8,
    minHeight: 60,
  },
  titles: { paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 18, gap: 6 },
  scroll: { flexGrow: 1 },
  sceneScroll: { flexGrow: 1 },
  footer: { paddingHorizontal: GUTTER, paddingTop: 10, gap: 10 },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: GUTTER - 6,
    marginVertical: 6,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 20,
  },
  offlineText: { flex: 1 },
});
