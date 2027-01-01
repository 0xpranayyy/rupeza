import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { OnNote, useTheme } from '@/theme/ThemeProvider';
import { RADIUS } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Sheet } from '@/ui/Sheet';
import { SlideToApprove } from '@/ui/SlideToApprove';
import { Text } from '@/ui/Text';
import { t } from '@/i18n';

interface Props {
  visible: boolean;
  onClose: () => void;
  title: string;
  summary: ReactNode;
  approveLabel: string;
  /** Approved by sliding, on a strip of the note this amount belongs to. */
  slide?: number;
  busy: boolean;
  onApprove: () => void;
}

/**
 * Stands where the bank's secure PIN screen will open. It never asks for a
 * PIN, and does not imitate the screen that will.
 */
export function ApprovalSheet({ visible, onClose, title, summary, approveLabel, slide, busy, onApprove }: Props) {
  const theme = useTheme();
  return (
    <Sheet visible={visible} onClose={busy ? () => undefined : onClose} title={title}>
      {summary}
      <View style={[styles.note, { backgroundColor: theme.surface }]}>
        <Icon name="lock" color={theme.ink} />
        <Text variant="small" style={styles.text}>
          {t(
            'This is a test approval. In the live app your bank’s own secure screen opens here for your UPI PIN. Don’t type your PIN anywhere in this build.',
          )}
        </Text>
      </View>
      {slide ? (
        <OnNote amount={slide}>
          <SlideToApprove label={approveLabel} busy={busy} onApprove={onApprove} />
        </OnNote>
      ) : (
        <Button label={approveLabel} onPress={onApprove} loading={busy} />
      )}
      <Button label={t('Cancel')} kind="quiet" onPress={onClose} disabled={busy} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: RADIUS.control },
  text: { flex: 1 },
});
