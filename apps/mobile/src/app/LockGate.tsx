import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Picture } from '@/art/Scenes';
import { usePreferences } from '@/data/preferences';
import { useSession } from '@/data/session';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Mark } from '@/ui/Brand';
import { Button } from '@/ui/Button';
import { SceneBackdrop } from '@/ui/Page';
import { Text } from '@/ui/Text';

const GRACE = 30_000;

/** Covers the app in the task switcher, and locks it after time away when app lock is on. */
export function LockGate({ children }: PropsWithChildren) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const appLock = usePreferences((state) => state.appLock);
  const ready = useSession((state) => state.phase === 'ready');
  const [locked, setLocked] = useState(appLock);
  const [covered, setCovered] = useState(false);
  const leftAt = useRef<number | null>(null);
  const prompting = useRef(false);

  const unlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    try {
      const result = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock Rupeza' });
      if (result.success) setLocked(false);
    } finally {
      prompting.current = false;
    }
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setCovered(false);
        if (leftAt.current && Date.now() - leftAt.current > GRACE && usePreferences.getState().appLock) setLocked(true);
        leftAt.current = null;
      } else if (!prompting.current) {
        // The system's own unlock prompt also makes the app inactive; that isn't leaving.
        setCovered(true);
        if (state === 'background') leftAt.current ??= Date.now();
      }
    });
    return () => subscription.remove();
  }, []);

  const barred = locked && appLock && ready;
  useEffect(() => {
    if (barred) void unlock();
  }, [barred, unlock]);

  const scene = theme.scenes.vermilion;
  return (
    <View style={styles.fill}>
      <View
        style={styles.fill}
        accessibilityElementsHidden={barred}
        importantForAccessibility={barred ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {barred ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: scene.deep }]} accessibilityViewIsModal>
          <SceneBackdrop scene={scene} ribbons="brand" />
          <View style={styles.middle}>
            <Picture name="padlock" width={300} />
          </View>
          <View style={[styles.bottom, { paddingBottom: insets.bottom + 20 }]}>
            <Text variant="title" color={scene.onDeep}>
              Rupeza is locked
            </Text>
            <Button label="Unlock" scene={scene} onPress={() => void unlock()} />
          </View>
        </View>
      ) : covered && ready ? (
        <View style={[StyleSheet.absoluteFill, styles.cover, { backgroundColor: scene.wash }]}>
          <Mark size={92} color={scene.onWash} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cover: { alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bottom: { paddingHorizontal: GUTTER, gap: 18 },
});
