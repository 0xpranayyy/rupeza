import { useIsFocused } from '@react-navigation/native';
import { cleanText, parseUpiQr, TEST_QRS } from '@rupeza/core';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootScreen } from '@/app/navigation';
import { describeError, describeQrError, type Message } from '@/data/copy';
import { feedback } from '@/data/feedback';
import { haptic } from '@/data/haptics';
import { getProvider, simulator } from '@/providers';
import { AlwaysDark } from '@/theme/ThemeProvider';
import { GUTTER, RADIUS, themes } from '@/theme/tokens';
import { Row, TestBadge } from '@/ui/Bits';
import { Button, IconButton } from '@/ui/Button';
import { Confirm, Sheet } from '@/ui/Sheet';
import { OfflineBar } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';
import { sample, t } from '@/i18n';

/** The camera ground stays dark in both themes so the code is the brightest thing on screen. */
const DARK = { ground: themes.dark.background, raised: themes.dark.surface, text: themes.dark.ink };

function Scanner({ navigation }: RootScreen<'Scan'>) {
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
      setProblem(describeQrError(result.error));
      return;
    }
    feedback.scanned();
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
        <IconButton icon="close" label={t('Close scanner')} onPress={() => navigation.goBack()} />
        <TestBadge />
      </View>
      <OfflineBar />

      <View style={styles.middle}>
        {granted ? (
          <>
            <View style={[styles.window, { width: window, height: window }]}>
              {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => (
                <View
                  key={corner}
                  style={[styles.corner, styles[corner], { borderColor: checking ? themes.dark.verified : DARK.text }]}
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
              {checking ? t('Checking who this is') : t('Point at a UPI code')}
            </Text>
          </>
        ) : permission ? (
          <View style={styles.ask}>
            <Text variant="title" color={DARK.text}>
              {broken ? t('The camera won’t open') : t('Let Rupeza see the code')}
            </Text>
            <Text color={themes.dark.muted}>
              {broken
                ? t('Close other apps that use it, or pay with a UPI ID.')
                : blocked
                  ? t('Camera access is off for Rupeza. Turn it on in Settings, or pay with a UPI ID.')
                  : t('The camera only reads payment codes. Nothing is recorded or saved.')}
            </Text>
            <View style={styles.askButton}>
              {broken ? (
                <Button label={t('Try again')} onPress={() => setBroken(false)} />
              ) : blocked && Platform.OS !== 'web' ? (
                <Button label={t('Open Settings')} onPress={() => void Linking.openSettings()} />
              ) : (
                <Button
                  label={t('Allow camera')}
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
          <IconButton icon="torch" label={t('Torch')} selected={torch} size={58} onPress={() => setTorch(!torch)} />
        ) : null}
        {simulator ? (
          <Button
            label={t('Use a test code')}
            icon="qr"
            onPress={() => setSamples(true)}
            kind="quiet"
            style={styles.sample}
          />
        ) : null}
        <IconButton icon="at" label={t('Pay a UPI ID instead')} size={58} onPress={() => navigation.replace('UpiId')} />
      </View>

      <Sheet
        visible={samples}
        onClose={() => setSamples(false)}
        title={t('Test codes')}
        body={t('Each one leads to a different result.')}
      >
        <ScrollView style={{ maxHeight: height * 0.52, marginHorizontal: -GUTTER }}>
          {TEST_QRS.map((qr) => (
            <Row
              key={qr.id}
              title={sample(qr.title)}
              detail={sample(qr.outcome)}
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
        action={t('Scan again')}
        onConfirm={again}
        cancel={t('Go back')}
        onCancel={() => {
          setProblem(null);
          navigation.goBack();
        }}
      />
    </View>
  );
}

/** A viewfinder is dark whatever the phone is set to, and so is everything over it. */
export function Scan(props: RootScreen<'Scan'>) {
  return (
    <AlwaysDark>
      <Scanner {...props} />
    </AlwaysDark>
  );
}

const ARM = 38;
const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: GUTTER },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22, paddingHorizontal: GUTTER },
  window: { alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: ARM, height: ARM },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: RADIUS.group },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: RADIUS.group },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: RADIUS.group },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: RADIUS.group },
  hint: {
    backgroundColor: DARK.ground,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: RADIUS.control,
    overflow: 'hidden',
  },
  ask: { gap: 8, alignSelf: 'stretch' },
  askButton: { paddingTop: 14 },
  bottom: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: GUTTER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sample: { flex: 1 },
});
