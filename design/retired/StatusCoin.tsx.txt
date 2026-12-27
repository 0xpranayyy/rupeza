import type { PaymentStatus } from '@rupeza/core';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Icon, type IconName } from './Icon';

/** Among statuses, green is only for payments that went through. A failure is quiet grey rather than alarming. */
export const STATUS_BADGE: Record<PaymentStatus, { icon: IconName; fill: string; mark: string }> = {
  CREATED: { icon: 'activity', fill: '#FFC24A', mark: '#3D2600' },
  AWAITING_PIN: { icon: 'activity', fill: '#FFC24A', mark: '#3D2600' },
  PENDING: { icon: 'activity', fill: '#FFC24A', mark: '#3D2600' },
  SUCCESS: { icon: 'check', fill: '#1FA757', mark: '#FFFFFF' },
  FAILED: { icon: 'close', fill: '#D6D3CE', mark: '#2B2927' },
  DECLINED: { icon: 'close', fill: '#D6D3CE', mark: '#2B2927' },
  REVERSED: { icon: 'returned', fill: '#7CBDF9', mark: '#0B2E4E' },
};

export function StatusBadge({ status, size }: { status: PaymentStatus; size: number }) {
  const theme = useTheme();
  const { icon, fill, mark } = STATUS_BADGE[status];
  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: Math.max(2, size * 0.09),
          backgroundColor: fill,
          borderColor: theme.background,
        },
      ]}
    >
      <Icon name={icon} color={mark} size={size * 0.54} weight={2.8} />
    </View>
  );
}

const styles = StyleSheet.create({ badge: { alignItems: 'center', justifyContent: 'center' } });
