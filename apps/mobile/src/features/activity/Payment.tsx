import { isInFlight } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError, describeOutcome, STATUS_LABEL } from '@/data/copy';
import { feedback } from '@/data/feedback';
import { refreshPayments, usePayees, usePayment } from '@/data/queries';
import { formatMoment, formatTime } from '@/data/time';
import { toast } from '@/data/toast';
import { Receipt, shareReceipt } from '@/features/pay/Receipt';
import { getProvider } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, LINE } from '@/theme/tokens';
import { Group, Heading, Notice, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Hang } from '@/ui/Hang';
import { lineFor, statusColor } from '@/ui/Line';
import { Money } from '@/ui/Money';
import { Page } from '@/ui/Page';
import { Failure, Skeleton } from '@/ui/States';
import { Text } from '@/ui/Text';

export function PaymentDetails({ navigation, route }: RootScreen<'Payment'>) {
  const { paymentId } = route.params;
  const theme = useTheme();
  const query = usePayment(paymentId);
  const payees = usePayees();
  const check = useMutation({
    mutationFn: () => getProvider().refreshPayment(paymentId),
    onSuccess: (payment) => {
      refreshPayments();
      if (isInFlight(payment.status)) toast('Still pending');
      else feedback.result(payment.status);
    },
  });

  const payment = query.data;
  if (!payment)
    return (
      <Page title={query.isError ? undefined : 'Payment'}>
        {query.isError ? <Failure error={query.error} onRetry={() => void query.refetch()} /> : <Skeleton rows={5} />}
      </Page>
    );

  const received = payment.direction === 'RECEIVED';
  const words = describeOutcome(payment);
  const payee = payees.data?.find((entry) => entry.vpa === payment.counterparty.vpa);
  const failure = check.error ? describeError(check.error) : null;
  return (
    <Page
      footer={
        isInFlight(payment.status) ? (
          <Button label="Check status" onPress={() => check.mutate()} loading={check.isPending} />
        ) : payee ? (
          <Button
            label={received ? `Pay ${payment.counterparty.name.split(' ')[0]}` : 'Pay again'}
            onPress={() => navigation.navigate('Amount', { payee })}
          />
        ) : undefined
      }
    >
      <Hang
        state={lineFor(payment.status)}
        above={
          <Text variant="title" color={statusColor(theme, payment.status)} style={styles.title}>
            {words.title}
          </Text>
        }
      >
        <Money amount={payment.amount} max={76} />
        <Text variant="heading">{payment.counterparty.name}</Text>
        {payment.status === 'SUCCESS' ? null : <Text style={styles.body}>{words.body}</Text>}
        {failure ? (
          <View style={styles.failure}>
            <Notice icon="offline" tone="bad" title={failure.title} body={failure.body} />
          </View>
        ) : null}
      </Hang>
      <Text variant="small" muted style={styles.test}>
        Test payment. No real money moved.
      </Text>
      <View style={styles.facts}>
        <Receipt payment={payment} />
      </View>

      <Heading>What happened</Heading>
      <View style={styles.timeline}>
        {payment.timeline.map((event, index) => (
          <View key={`${event.status}-${event.at}`} style={styles.event} accessible>
            <View style={styles.rail}>
              <View style={[styles.node, { backgroundColor: statusColor(theme, event.status) }]} />
              {index < payment.timeline.length - 1 ? (
                <View style={[styles.wire, { backgroundColor: theme.ink }]} />
              ) : null}
            </View>
            <View style={styles.eventText}>
              <Text variant="strong">
                {event.status === 'CREATED'
                  ? 'Started'
                  : event.status === 'AWAITING_PIN'
                    ? 'Bank’s PIN screen opened'
                    : event.status === 'PENDING'
                      ? 'Sent to the bank'
                      : received && event.status === 'SUCCESS'
                        ? 'Received'
                        : STATUS_LABEL[event.status]}
              </Text>
              <Text variant="small" muted>
                {index === 0 ? formatMoment(event.at) : formatTime(event.at)}
              </Text>
            </View>
          </View>
        ))}
      </View>
      <Group>
        <Row icon="share" title="Share receipt" onPress={() => shareReceipt(payment)} />
        <Row
          icon="help"
          title="Get help with this payment"
          chevron
          onPress={() => navigation.navigate('Support', { paymentId })}
        />
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, lineHeight: 34 },
  body: { paddingTop: 6 },
  failure: { paddingTop: 14 },
  facts: { paddingTop: 10 },
  test: { paddingHorizontal: GUTTER, paddingTop: 4 },
  timeline: { paddingHorizontal: GUTTER, paddingTop: 8 },
  event: { flexDirection: 'row', gap: 14 },
  rail: { alignItems: 'center', width: 12, paddingTop: 6 },
  node: { width: 11, height: 11 },
  wire: { width: LINE.small, flex: 1, marginBottom: -6 },
  eventText: { paddingBottom: 14 },
});
