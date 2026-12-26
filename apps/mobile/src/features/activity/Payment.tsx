import { formatPaise, speakPaise } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { Picture } from '@/art/Scenes';
import { describeError, describeOutcome, STATUS_LABEL } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { refreshPayments, useAccounts, usePayees, usePayment } from '@/data/queries';
import { formatMoment, formatTime } from '@/data/time';
import { toast } from '@/data/toast';
import { STATUS_PICTURE } from '@/features/pay/Outcome';
import { getProvider } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, STATUS_TONE } from '@/theme/tokens';
import { Dots, Heading, Notice, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Page, SceneBackdrop } from '@/ui/Page';
import { Failure, Skeleton } from '@/ui/States';
import { Text } from '@/ui/Text';

function Line({ label, value, onCopy }: { label: string; value: string; onCopy?: () => void }) {
  const theme = useTheme();
  return (
    <>
      <Row
        title={value}
        detail={label}
        label={`${label}: ${value}${onCopy ? '. Copy' : ''}`}
        onPress={onCopy}
        trailing={onCopy ? <Icon name="copy" color={theme.muted} size={22} /> : undefined}
      />
      <View style={styles.pad}>
        <Dots />
      </View>
    </>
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
  const scene = theme.scenes[STATUS_TONE[payment.status]];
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
        <View style={[styles.card, { backgroundColor: scene.deep }]}>
          <SceneBackdrop scene={scene} ribbons="tonal" stops={[0, 0.3, 0.52, 1]} />
          <View style={styles.picture}>
            <Picture name={STATUS_PICTURE[payment.status]} width={190} />
          </View>
          <Text variant="strong" color={scene.bright}>
            {words.title}
          </Text>
          <Text variant="poster" color={scene.onDeep} figures accessibilityLabel={speakPaise(payment.amount)}>
            {formatPaise(payment.amount)}
          </Text>
          <Text color={scene.onDeep}>{words.body}</Text>
        </View>
        {failure ? <Notice icon="offline" tone="bad" title={failure.title} body={failure.body} /> : null}
      </View>

      <Heading>Details</Heading>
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

      <Heading>What happened</Heading>
      <View style={styles.timeline}>
        {payment.timeline.map((event, index) => (
          <View key={`${event.status}-${event.at}`} style={styles.event} accessible>
            <View style={styles.rail}>
              <View
                style={[
                  styles.node,
                  { backgroundColor: theme.scenes[STATUS_TONE[event.status]].wash, borderColor: theme.ink },
                ]}
              />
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
    </Page>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: GUTTER, gap: 12 },
  card: { borderRadius: 36, overflow: 'hidden', padding: 24, paddingTop: 14, gap: 3 },
  picture: { alignItems: 'center', paddingBottom: 14 },
  timeline: { paddingHorizontal: GUTTER + 4, paddingTop: 6, paddingBottom: 10 },
  event: { flexDirection: 'row', gap: 16 },
  rail: { alignItems: 'center', width: 16, paddingTop: 4 },
  node: { width: 15, height: 15, borderRadius: 8, borderWidth: 2 },
  wire: { width: 2, flex: 1, marginVertical: 3 },
  eventText: { paddingBottom: 18 },
});
