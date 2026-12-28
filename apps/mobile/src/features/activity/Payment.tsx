import { isInFlight } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError, describeOutcome, statusLabel } from '@/data/copy';
import { feedback } from '@/data/feedback';
import { refreshPayments, usePayees, usePayment } from '@/data/queries';
import { formatMoment, formatTime } from '@/data/time';
import { toast } from '@/data/toast';
import { Receipt, shareReceipt } from '@/features/pay/Receipt';
import { getProvider } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { INSET, Group, Heading, Notice, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Avatar, statusColor } from '@/ui/Seal';
import { Money } from '@/ui/Money';
import { Page } from '@/ui/Page';
import { Failure, Skeleton } from '@/ui/States';
import { Text } from '@/ui/Text';
import { t } from '@/i18n';

export function PaymentDetails({ navigation, route }: RootScreen<'Payment'>) {
  const { paymentId } = route.params;
  const theme = useTheme();
  const query = usePayment(paymentId);
  const payees = usePayees();
  const check = useMutation({
    mutationFn: () => getProvider().refreshPayment(paymentId),
    onSuccess: (payment) => {
      refreshPayments();
      if (isInFlight(payment.status)) toast(t('Still pending'));
      else feedback.result(payment.status);
    },
  });

  const payment = query.data;
  if (!payment)
    return (
      <Page title={query.isError ? undefined : t('Payment')}>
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
          <Button label={t('Check status')} onPress={() => check.mutate()} loading={check.isPending} />
        ) : payee ? (
          <Button
            label={received ? t('Pay {name}', { name: payment.counterparty.name.split(' ')[0]! }) : t('Pay again')}
            onPress={() => navigation.navigate('Amount', { payee })}
          />
        ) : undefined
      }
    >
      <View style={styles.top}>
        <Avatar id={payment.counterparty.vpa} name={payment.counterparty.name} size={84} />
        <Text variant="heading" align="center" style={styles.name}>
          {payment.counterparty.name}
        </Text>
        <Money amount={payment.amount} max={64} align="center" />
        <Text variant="strong" align="center" color={statusColor(theme, payment.status)}>
          {words.title}
        </Text>
        {payment.status === 'SUCCESS' ? null : (
          <Text align="center" muted>
            {words.body}
          </Text>
        )}
        <Text variant="small" muted align="center">
          {t('Test payment. No real money moved.')}
        </Text>
      </View>
      {failure ? (
        <View style={styles.failure}>
          <Notice icon="offline" tone="bad" title={failure.title} body={failure.body} />
        </View>
      ) : null}
      <View style={styles.facts}>
        <Receipt payment={payment} />
      </View>

      <Heading>{t('What happened')}</Heading>
      <View style={styles.timeline}>
        {payment.timeline.map((event, index) => (
          <View key={`${event.status}-${event.at}`} style={styles.event} accessible>
            <View style={styles.rail}>
              <View style={[styles.node, { backgroundColor: statusColor(theme, event.status) }]} />
              {index < payment.timeline.length - 1 ? (
                <View style={[styles.wire, { backgroundColor: theme.rule }]} />
              ) : null}
            </View>
            <View style={styles.eventText}>
              <Text variant="strong">
                {event.status === 'CREATED'
                  ? t('Started')
                  : event.status === 'AWAITING_PIN'
                    ? t('Bank’s PIN screen opened')
                    : event.status === 'PENDING'
                      ? t('Sent to the bank')
                      : received && event.status === 'SUCCESS'
                        ? t('Received')
                        : statusLabel(event.status)}
              </Text>
              <Text variant="small" muted>
                {index === 0 ? formatMoment(event.at) : formatTime(event.at)}
              </Text>
            </View>
          </View>
        ))}
      </View>
      <Group>
        <Row icon="share" title={t('Share receipt')} onPress={() => shareReceipt(payment)} />
        <Row
          icon="help"
          title={t('Get help with this payment')}
          chevron
          onPress={() => navigation.navigate('Support', { paymentId })}
        />
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', paddingHorizontal: GUTTER + 8, gap: 2 },
  name: { paddingTop: 8 },
  failure: { paddingHorizontal: GUTTER, paddingTop: 14 },
  facts: { paddingTop: 18 },
  timeline: { paddingHorizontal: GUTTER + INSET, paddingTop: 4, paddingBottom: 6 },
  event: { flexDirection: 'row', gap: 14 },
  rail: { alignItems: 'center', width: 12, paddingTop: 6 },
  node: { width: 11, height: 11, borderRadius: 6 },
  wire: { width: 2, flex: 1, marginBottom: -6 },
  eventText: { paddingBottom: 14 },
});
