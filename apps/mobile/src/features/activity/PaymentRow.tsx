import { formatPaise, isInFlight, type Payment } from '@rupeza/core';
import { memo } from 'react';
import { StyleSheet } from 'react-native';
import { statusLabel } from '@/data/copy';
import { formatMoment, formatTime } from '@/data/time';
import { useTheme } from '@/theme/ThemeProvider';
import { Row } from '@/ui/Bits';
import { Avatar } from '@/ui/Seal';
import { Text } from '@/ui/Text';
import { speak, t } from '@/i18n';

export const PaymentRow = memo(function PaymentRow({
  payment,
  onOpen,
  grouped,
}: {
  payment: Payment;
  onOpen: (id: string) => void;
  grouped?: boolean;
}) {
  const theme = useTheme();
  const received = payment.direction === 'RECEIVED';
  const settled = payment.status === 'SUCCESS';
  const when = grouped ? formatTime(payment.createdAt) : formatMoment(payment.createdAt);
  const detail = settled
    ? payment.note
      ? `${when}, ${payment.note}`
      : when
    : `${statusLabel(payment.status)}, ${when}`;
  const moved = settled || isInFlight(payment.status);
  return (
    <Row
      leading={<Avatar id={payment.counterparty.vpa} name={payment.counterparty.name} />}
      title={payment.counterparty.name}
      detail={detail}
      even
      label={`${t(received ? 'Received from {name}' : 'Paid {name}', { name: payment.counterparty.name })}, ${speak(payment.amount)}, ${statusLabel(payment.status)}, ${when}`}
      onPress={() => onOpen(payment.id)}
      trailing={
        <Text
          variant="strong"
          figures
          color={received && settled ? theme.positive : moved ? theme.ink : theme.muted}
          style={moved ? undefined : styles.struck}
        >
          {received && settled ? '+' : ''}
          {formatPaise(payment.amount)}
        </Text>
      }
    />
  );
});

const styles = StyleSheet.create({
  struck: { textDecorationLine: 'line-through' },
});
