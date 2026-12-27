import { buildUpiQr } from '@rupeza/core';
import * as Clipboard from 'expo-clipboard';
import { StyleSheet, View } from 'react-native';
import { useVpas } from '@/data/queries';
import { useSession } from '@/data/session';
import { toast } from '@/data/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { BRAND, GUTTER } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Stage } from '@/ui/Page';
import { QrCode } from '@/ui/QrCode';
import { Failure, Skeleton } from '@/ui/States';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';

export function MyCode() {
  const theme = useTheme();
  const { width, height } = useFrame();
  const profile = useSession((state) => state.profile);
  const vpas = useVpas();
  const address = vpas.data?.find((vpa) => vpa.isPrimary)?.address;
  const size = Math.min(width - GUTTER * 2 - 30, height * 0.42);

  return (
    <Stage
      footer={
        address ? (
          <Button
            label="Copy UPI ID"
            icon="copy"
            onPress={() => void Clipboard.setStringAsync(address).then(() => toast('UPI ID copied'))}
          />
        ) : undefined
      }
    >
      <View style={styles.middle}>
        {address && profile ? (
          <View style={[styles.plate, { borderColor: theme.edge }]}>
            <QrCode
              value={buildUpiQr({ payeeVpa: address, name: profile.name })}
              size={size}
              label={`Your payment code for ${address}`}
            />
            <Text variant="heading" align="center" color={BRAND.ink}>
              {profile.name}
            </Text>
            <Text align="center" color="#6A6763">
              {address}
            </Text>
          </View>
        ) : vpas.isError ? (
          <Failure error={vpas.error} onRetry={() => void vpas.refetch()} />
        ) : (
          <Skeleton rows={2} />
        )}
        <Text variant="small" muted align="center">
          This is a test code. Real UPI apps can’t pay it.
        </Text>
      </View>
    </Stage>
  );
}

const styles = StyleSheet.create({
  middle: { flexGrow: 1, justifyContent: 'center', paddingVertical: 20, gap: 20 },
  plate: {
    alignSelf: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderRadius: 36,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 26,
    boxShadow: '0 18px 44px rgba(0,0,0,0.12)',
  },
});
