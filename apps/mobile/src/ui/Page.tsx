import { useNavigation } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import type { PropsWithChildren, ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsOffline } from '@/data/network';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, RADIUS } from '@/theme/tokens';
import { TestBadge } from './Bits';
import { IconButton } from './Button';
import { Ground } from './Engraving';
import { Icon } from './Icon';
import { useTabSpace } from './TabBar';
import { Text } from './Text';
import { t } from '@/i18n';

interface HeaderProps {
  back?: 'back' | 'close' | 'none';
  onBack?: () => void;
}

export function Header({ back = 'back', onBack, title, bare }: HeaderProps & { title?: string; bare?: boolean }) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      {back === 'none' ? (
        <Text variant="title" style={styles.fill}>
          {title ?? ''}
        </Text>
      ) : (
        <IconButton
          icon={back}
          edge={bare}
          plain={bare}
          label={back === 'close' ? t('Close') : t('Back')}
          onPress={onBack ?? (() => navigation.canGoBack() && navigation.goBack())}
        />
      )}
      <TestBadge />
    </View>
  );
}

export function OfflineBar() {
  const theme = useTheme();
  if (!useIsOffline()) return null;
  return (
    <View
      style={[styles.offline, { backgroundColor: theme.surface, borderColor: theme.rule }]}
      accessibilityRole="alert"
    >
      <Icon name="offline" color={theme.ink} size={20} />
      <Text variant="small" style={styles.offlineText}>
        {t('You’re offline. Payments will work once you’re connected.')}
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
  // A tab has nothing to go back to, so its title takes that place.
  const root = header.back === 'none';
  const tabs = useTabSpace();
  const top =
    title && !root ? (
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
      <Header {...header} title={root ? title : undefined} />
      <OfflineBar />
      {fixed ? (
        <View style={styles.fill}>
          {top ?? <View style={styles.gap} />}
          {children}
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: footer ? 24 : root ? tabs : insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {top ?? <View style={styles.gap} />}
          {children}
        </ScrollView>
      )}
      {footer ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 4 }]}>{footer}</View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

interface StageProps extends HeaderProps {
  footer?: ReactNode;
}

/** A page with one thing on it: an amount, a person, a code. The child decides how to fill the space. */
export function Stage({ footer, children, ...header }: PropsWithChildren<StageProps>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
      <StatusBar style={theme.name === 'dark' ? 'light' : 'dark'} />
      <Ground />
      <Header {...header} bare />
      <OfflineBar />
      <ScrollView
        contentContainerStyle={styles.scroll}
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
    paddingHorizontal: GUTTER,
    paddingBottom: 8,
    minHeight: 60,
  },
  titles: { paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 20, gap: 6 },
  gap: { height: 14 },
  scroll: { flexGrow: 1 },
  footer: { paddingHorizontal: GUTTER, paddingTop: 12, gap: 10 },
  offline: {
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: GUTTER,
    marginVertical: 6,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: RADIUS.control,
  },
  offlineText: { flex: 1 },
});
