import { formatPaise, speakPaise, type Payment } from '@rupeza/core';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { STATUS_LABEL } from '@/data/copy';
import { formatMoment, formatTime } from '@/data/time';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Avatar, Dots, Row } from '@/ui/Bits';
import { Text } from '@/ui/Text';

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
    : `${STATUS_LABEL[payment.status]}, ${when}`;
  const moved = settled || payment.status === 'PENDING';
  return (
    <View>
      <Row
        leading={
          <Avatar
            name={payment.counterparty.name}
            vpa={payment.counterparty.vpa}
            merchant={payment.counterparty.isMerchant}
          />
        }
        title={payment.counterparty.name}
        detail={detail}
        label={`${received ? 'Received from' : 'Paid'} ${payment.counterparty.name}, ${speakPaise(payment.amount)}, ${STATUS_LABEL[payment.status]}, ${when}`}
        onPress={() => onOpen(payment.id)}
        trailing={
          <Text
            variant="strong"
            figures
            color={
              received && settled
                ? theme.positive
                : payment.status === 'PENDING'
                  ? theme.waiting
                  : moved
                    ? theme.ink
                    : theme.muted
            }
            style={moved ? undefined : styles.struck}
          >
            {received && settled ? '+' : ''}
            {formatPaise(payment.amount)}
          </Text>
        }
      />
      <View style={styles.line}>
        <Dots />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  line: { paddingHorizontal: GUTTER },
  struck: { textDecorationLine: 'line-through' },
});
