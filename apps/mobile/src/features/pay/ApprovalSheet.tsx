import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { Scene } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Sheet } from '@/ui/Sheet';
import { SlideToApprove } from '@/ui/SlideToApprove';
import { Text } from '@/ui/Text';

interface Props {
  visible: boolean;
  onClose: () => void;
  title: string;
  summary: ReactNode;
  approveLabel: string;
  scene: Scene;
  slide?: boolean;
  busy: boolean;
  onApprove: () => void;
}

/**
 * Stands where the bank's secure PIN screen will open. It never asks for a
 * PIN, and does not imitate the screen that will.
 */
export function ApprovalSheet({
  visible,
  onClose,
  title,
  summary,
  approveLabel,
  scene,
  slide,
  busy,
  onApprove,
}: Props) {
  const theme = useTheme();
  return (
    <Sheet visible={visible} onClose={busy ? () => undefined : onClose} title={title}>
      {summary}
      <View style={[styles.note, { backgroundColor: theme.sunken }]}>
        <Icon name="lock" color={theme.ink} />
        <Text variant="small" style={styles.text}>
          This is a test approval. In the live app your bank’s own secure screen opens here for your UPI PIN. Don’t type
          your PIN anywhere in this build.
        </Text>
      </View>
      {slide ? (
        <View style={[styles.slide, { backgroundColor: scene.deep }]}>
          <SlideToApprove label={approveLabel} scene={scene} busy={busy} onApprove={onApprove} />
        </View>
      ) : (
        <Button label={approveLabel} onPress={onApprove} loading={busy} />
      )}
      <Button label="Cancel" kind="quiet" onPress={onClose} disabled={busy} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: 22 },
  text: { flex: 1 },
  slide: { borderRadius: 40, padding: 5 },
});
