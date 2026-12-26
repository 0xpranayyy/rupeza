import { buildUpiQr } from '@rupeza/core';
import * as Clipboard from 'expo-clipboard';
import { StyleSheet, View } from 'react-native';
import { useVpas } from '@/data/queries';
import { useSession } from '@/data/session';
import { toast } from '@/data/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ScenePage, SceneBackdrop } from '@/ui/Page';
import { QrCode } from '@/ui/QrCode';
import { Failure, Skeleton } from '@/ui/States';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';

export function MyCode() {
  const theme = useTheme();
  const scene = theme.scenes.rani;
  const { width, height } = useFrame();
  const profile = useSession((state) => state.profile);
  const vpas = useVpas();
  const address = vpas.data?.find((vpa) => vpa.isPrimary)?.address;
  const size = Math.min(width - GUTTER * 4, height * 0.42);

  return (
    <ScenePage
      scene={scene}
      backdrop={<SceneBackdrop scene={scene} ribbons="tonal" stops={[0, 0.5, 0.68, 1]} />}
      footer={
        address ? (
          <Button
            label="Copy UPI ID"
            icon="copy"
            scene={scene}
            onPress={() => void Clipboard.setStringAsync(address).then(() => toast('UPI ID copied'))}
          />
        ) : undefined
      }
    >
      <View style={styles.middle}>
        {address && profile ? (
          <QrCode
            value={buildUpiQr({ payeeVpa: address, name: profile.name })}
            size={size}
            label={`Your payment code for ${address}`}
          />
        ) : vpas.isError ? (
          <Failure error={vpas.error} onRetry={() => void vpas.refetch()} />
        ) : (
          <Skeleton rows={2} />
        )}
      </View>
      <View style={styles.words}>
        <Text variant="title" color={scene.onDeep} align="center">
          {profile?.name}
        </Text>
        <Text color={scene.bright} align="center">
          {address}
        </Text>
        <Text variant="small" color={scene.onDeep} align="center">
          This is a test code. Real UPI apps can’t pay it.
        </Text>
      </View>
    </ScenePage>
  );
}

const styles = StyleSheet.create({
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 20 },
  words: { gap: 4, paddingHorizontal: GUTTER, paddingBottom: 14 },
});
