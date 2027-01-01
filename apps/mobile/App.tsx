import { AnekDevanagari_400Regular } from '@expo-google-fonts/anek-devanagari/400Regular';
import { AnekDevanagari_500Medium } from '@expo-google-fonts/anek-devanagari/500Medium';
import { AnekDevanagari_600SemiBold } from '@expo-google-fonts/anek-devanagari/600SemiBold';
import { AnekLatin_400Regular } from '@expo-google-fonts/anek-latin/400Regular';
import { AnekLatin_500Medium } from '@expo-google-fonts/anek-latin/500Medium';
import { AnekLatin_600SemiBold } from '@expo-google-fonts/anek-latin/600SemiBold';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LockGate } from '@/app/LockGate';
import { Navigator } from '@/app/Navigator';
import { loadSounds } from '@/data/feedback';
import { watchNetwork } from '@/data/network';
import { usePreferences } from '@/data/preferences';
import { queryClient } from '@/data/queries';
import { useSession } from '@/data/session';
import { providerProblem } from '@/providers';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { BRAND } from '@/theme/tokens';
import { Empty } from '@/ui/States';
import { Toast } from '@/ui/Toast';
import { MAX_FRAME } from '@/ui/useFrame';
import { t } from '@/i18n';

void SplashScreen.preventAutoHideAsync();

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    AnekLatin_400Regular,
    AnekDevanagari_400Regular,
    AnekDevanagari_500Medium,
    AnekDevanagari_600SemiBold,
    AnekLatin_500Medium,
    AnekLatin_600SemiBold,
    RupezaNumerals: require('./assets/font/RupezaNumerals.ttf') as number,
  });
  const [booted, setBooted] = useState(false);

  useEffect(() => {
    const stop = watchNetwork();
    loadSounds();
    void (async () => {
      await usePreferences.getState().load();
      // A start-up fault lands on the first screen rather than a frozen splash.
      if (!providerProblem)
        await useSession
          .getState()
          .sync()
          .catch(() => useSession.setState({ phase: 'signedOut' }));
      setBooted(true);
    })();
    return stop;
  }, []);

  const ready = booted && (fontsLoaded || fontError !== null);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider style={styles.frame}>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            {providerProblem ? (
              <View style={styles.stopped}>
                <Empty
                  title={t('Payments aren’t set up')}
                  body={t(
                    'This build asks for a payment provider it doesn’t have, so Rupeza has stopped here. Nothing can be sent.',
                  )}
                />
              </View>
            ) : (
              <LockGate>
                <Navigator />
                <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
                  <Toast />
                </View>
              </LockGate>
            )}
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  stopped: { flex: 1, justifyContent: 'center', backgroundColor: BRAND.paper },
  root: { flex: 1, backgroundColor: BRAND.ink, alignItems: 'center' },
  frame: { flex: 1, width: '100%', maxWidth: MAX_FRAME, overflow: 'hidden' },
});
