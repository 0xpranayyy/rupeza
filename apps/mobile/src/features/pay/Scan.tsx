import { useIsFocused } from '@react-navigation/native';
import { cleanText, parseUpiQr, TEST_QRS } from '@rupeza/core';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootScreen } from '@/app/navigation';
import { Picture } from '@/art/Scenes';
import { describeError, QR_ERRORS, type Message } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { getProvider, simulator } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Row, TestBadge } from '@/ui/Bits';
import { Button, RoundButton } from '@/ui/Button';
import { Confirm, Sheet } from '@/ui/Sheet';
import { OfflineBar } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';

/** The camera ground stays dark in both themes so the code is the brightest thing on screen. */
const DARK = { ground: '#141210', raised: '#35302C', text: '#FFFFFF' };

export function Scan({ navigation }: RootScreen<'Scan'>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { width, height } = useFrame();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [broken, setBroken] = useState(false);
  const [problem, setProblem] = useState<Message | null>(null);
  const [checking, setChecking] = useState(false);
  const [samples, setSamples] = useState(false);
  // The camera reports one code many times a second; only the first may act.
  const busy = useRef(false);

  const read = async (data: string) => {
    if (busy.current) return;
    busy.current = true;
    setSamples(false);
    const result = parseUpiQr(data);
    if (!result.ok) {
      haptic.error();
      setProblem(QR_ERRORS[result.error]);
      return;
    }
    haptic.commit();
    setChecking(true);
    try {
      // The name on the code is only a claim. Show the one the provider confirms.
      const payee = await getProvider().resolvePayee(result.value.payeeVpa);
      navigation.replace('Amount', { payee, amount: result.value.amount, note: cleanText(result.value.note, 80) });
    } catch (error) {
      haptic.error();
      setProblem(describeError(error));
    } finally {
      setChecking(false);
    }
  };
  const again = () => {
    setProblem(null);
    busy.current = false;
  };

  const granted = permission?.granted && !broken;
  const blocked = permission && !permission.granted && !permission.canAskAgain;
  const window = Math.min(width * 0.7, height * 0.36);

  return (
    <View style={[styles.fill, { backgroundColor: DARK.ground }]}>
      <StatusBar style="light" />
      {granted && focused ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={problem || checking || samples ? undefined : ({ data }) => void read(data)}
          onMountError={() => setBroken(true)}
        />
      ) : null}
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <RoundButton
          icon="close"
          label="Close scanner"
          fill={DARK.raised}
          color={DARK.text}
          onPress={() => navigation.goBack()}
        />
        <View style={[styles.badge, { backgroundColor: DARK.ground }]}>
          <TestBadge scene={theme.scenes.vermilion} onDeep />
        </View>
      </View>
      <OfflineBar />

      <View style={styles.middle}>
        {granted ? (
          <>
            <View style={[styles.window, { width: window, height: window }]}>
              {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => (
                <View
                  key={corner}
                  style={[
                    styles.corner,
                    styles[corner],
                    { borderColor: checking ? theme.scenes.leaf.bright : DARK.text },
                  ]}
                />
              ))}
              {checking ? <ActivityIndicator color={DARK.text} size="large" /> : null}
            </View>
            <Text
              variant="strong"
              color={DARK.text}
              align="center"
              accessibilityLiveRegion="polite"
              style={styles.hint}
            >
              {checking ? 'Checking who this is' : 'Point at a UPI code'}
            </Text>
          </>
        ) : permission ? (
          <View style={styles.ask}>
            <Picture name="standee" width={Math.min(width * 0.74, height * 0.4)} />
            <Text variant="title" color={DARK.text} align="center">
              {broken ? 'The camera won’t open' : 'Let Rupeza see the code'}
            </Text>
            <Text color="#D3CBC3" align="center">
              {broken
                ? 'Close other apps that use it, or pay with a UPI ID.'
                : blocked
                  ? 'Camera access is off for Rupeza. Turn it on in Settings, or pay with a UPI ID.'
                  : 'The camera only reads payment codes. Nothing is recorded or saved.'}
            </Text>
            <View style={styles.askButton}>
              {broken ? (
                <Button label="Try again" scene={theme.scenes.vermilion} onPress={() => setBroken(false)} />
              ) : blocked && Platform.OS !== 'web' ? (
                <Button
                  label="Open Settings"
                  scene={theme.scenes.vermilion}
                  onPress={() => void Linking.openSettings()}
                />
              ) : (
                <Button
                  label="Allow camera"
                  scene={theme.scenes.vermilion}
                  onPress={() => void requestPermission().catch(() => setBroken(true))}
                />
              )}
            </View>
          </View>
        ) : (
          <ActivityIndicator color={DARK.text} />
        )}
      </View>

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        {granted ? (
          <RoundButton
            icon="torch"
            label="Torch"
            selected={torch}
            size={60}
            fill={torch ? DARK.text : DARK.raised}
            color={torch ? DARK.ground : DARK.text}
            onPress={() => setTorch(!torch)}
          />
        ) : null}
        {simulator ? (
          <Button
            label="Use a test code"
            icon="qr"
            onPress={() => setSamples(true)}
            style={[styles.sample, { backgroundColor: DARK.raised }]}
            scene={{ ...theme.scenes.vermilion, bright: DARK.raised, onBright: DARK.text }}
          />
        ) : null}
        <RoundButton
          icon="at"
          label="Pay a UPI ID instead"
          size={60}
          fill={DARK.raised}
          color={DARK.text}
          onPress={() => navigation.replace('UpiId')}
        />
      </View>

      <Sheet
        visible={samples}
        onClose={() => setSamples(false)}
        title="Test codes"
        body="Each one leads to a different result."
      >
        <ScrollView style={{ maxHeight: height * 0.52, marginHorizontal: -GUTTER }}>
          {TEST_QRS.map((qr) => (
            <Row
              key={qr.id}
              title={qr.title}
              detail={qr.outcome}
              icon="qr"
              chevron
              onPress={() => void read(qr.data)}
            />
          ))}
        </ScrollView>
      </Sheet>
      <Confirm
        visible={problem !== null}
        onClose={again}
        title={problem?.title ?? ''}
        body={problem?.body}
        action="Scan again"
        onConfirm={again}
        cancel="Go back"
        onCancel={() => {
          setProblem(null);
          navigation.goBack();
        }}
      />
    </View>
  );
}

const ARM = 38;
const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: GUTTER - 4 },
  badge: { borderRadius: 20 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22, paddingHorizontal: GUTTER },
  window: { alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: ARM, height: ARM },
  tl: { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 26 },
  tr: { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 26 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 26 },
  br: { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 26 },
  hint: { backgroundColor: '#141210', paddingHorizontal: 18, paddingVertical: 9, borderRadius: 22, overflow: 'hidden' },
  ask: { alignItems: 'center', gap: 8 },
  askButton: { alignSelf: 'stretch', paddingTop: 14 },
  bottom: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: GUTTER - 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sample: { flex: 1 },
});
