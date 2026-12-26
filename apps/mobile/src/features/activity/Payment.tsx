import { formatPaise, speakPaise } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError, describeOutcome, STATUS_LABEL } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { refreshPayments, useAccounts, usePayees, usePayment } from '@/data/queries';
import { formatMoment, formatTime } from '@/data/time';
import { toast } from '@/data/toast';
import { STATUS_PICTURE } from '@/features/pay/Outcome';
import { getProvider } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, STATUS_TONE } from '@/theme/tokens';
import { Group, Heading, Notice, Row } from '@/ui/Bits';
import { Artwork } from '@/ui/Artwork';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Page } from '@/ui/Page';
import { Failure, Skeleton } from '@/ui/States';
import { Text } from '@/ui/Text';

function Line({ label, value, onCopy }: { label: string; value: string; onCopy?: () => void }) {
  const theme = useTheme();
  return (
    <Row
      title={value}
      detail={label}
      label={`${label}: ${value}${onCopy ? '. Copy' : ''}`}
      onPress={onCopy}
      trailing={onCopy ? <Icon name="copy" color={theme.muted} size={22} /> : undefined}
    />
  );
}

export function PaymentDetails({ navigation, route }: RootScreen<'Payment'>) {
  const { paymentId } = route.params;
  const theme = useTheme();
  const query = usePayment(paymentId);
  const accounts = useAccounts();
  const payees = usePayees();
  const check = useMutation({
    mutationFn: () => getProvider().refreshPayment(paymentId),
    onSuccess: (payment) => {
      refreshPayments();
      if (payment.status === 'PENDING') toast('Still pending');
      else haptic.success();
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
  const account = accounts.data?.find((entry) => entry.id === payment.accountId);
  const payee = payees.data?.find((entry) => entry.vpa === payment.counterparty.vpa);
  const failure = check.error ? describeError(check.error) : null;
  const copy = async (value: string, what: string) => {
    await Clipboard.setStringAsync(value);
    toast(`${what} copied`);
  };

  return (
    <Page
      footer={
        payment.status === 'PENDING' ? (
          <Button label="Check status" onPress={() => check.mutate()} loading={check.isPending} />
        ) : payee ? (
          <Button
            label={received ? `Pay ${payment.counterparty.name.split(' ')[0]}` : 'Pay again'}
            onPress={() => navigation.navigate('Amount', { payee })}
          />
        ) : undefined
      }
    >
      <View style={styles.pad}>
        <Artwork
          picture={STATUS_PICTURE[payment.status]}
          tone={STATUS_TONE[payment.status]}
          width={180}
          style={styles.picture}
        />
        <View style={styles.summary}>
          <Text muted align="center">
            {words.title}
          </Text>
          <Text variant="poster" align="center" figures accessibilityLabel={speakPaise(payment.amount)}>
            {formatPaise(payment.amount)}
          </Text>
          <Text muted align="center">
            {words.body}
          </Text>
        </View>
        {failure ? <Notice icon="offline" tone="bad" title={failure.title} body={failure.body} /> : null}
      </View>

      <Heading>Details</Heading>
      <Group>
        <Line label={received ? 'From' : 'To'} value={payment.counterparty.name} />
        <Line
          label="Their UPI ID"
          value={payment.counterparty.vpa}
          onCopy={() => void copy(payment.counterparty.vpa, 'UPI ID')}
        />
        {account ? (
          <Line label={received ? 'Into' : 'From'} value={`${account.bankName} ${account.maskedNumber}`} />
        ) : null}
        {payment.note ? <Line label="Note" value={payment.note} /> : null}
        {payment.bankReference ? (
          <Line
            label="Test reference, not a real bank reference"
            value={payment.bankReference}
            onCopy={() => void copy(payment.bankReference!, 'Reference')}
          />
        ) : null}
      </Group>

      <Heading>What happened</Heading>
      <Group>
        <View style={styles.timeline}>
          {payment.timeline.map((event, index) => (
            <View key={`${event.status}-${event.at}`} style={styles.event} accessible>
              <View style={styles.rail}>
                <View style={[styles.node, { backgroundColor: theme.tones[STATUS_TONE[event.status]].wash }]} />
                {index < payment.timeline.length - 1 ? (
                  <View style={[styles.wire, { backgroundColor: theme.line }]} />
                ) : null}
              </View>
              <View style={styles.eventText}>
                <Text variant="strong">
                  {event.status === 'CREATED'
                    ? 'Started'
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
  pad: { paddingHorizontal: GUTTER, gap: 12 },
  picture: { height: 190 },
  summary: { alignItems: 'center', gap: 2, paddingTop: 14, paddingHorizontal: 8 },
  timeline: { paddingHorizontal: 20, paddingTop: 20 },
  event: { flexDirection: 'row', gap: 16 },
  rail: { alignItems: 'center', width: 16, paddingTop: 4 },
  node: { width: 12, height: 12, borderRadius: 6 },
  wire: { width: 1.5, flex: 1, marginVertical: 3 },
  eventText: { paddingBottom: 18 },
});
