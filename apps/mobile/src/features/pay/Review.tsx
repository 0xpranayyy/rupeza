import { formatPaise, spellPaise, toUpiError, type LinkedAccount } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError } from '@/data/copy';
import { secondLook, usePast } from '@/data/habits';
import { haptic } from '@/data/haptics';
import { useIsOffline } from '@/data/network';
import { queryClient, useAccounts } from '@/data/queries';
import { getProvider } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { WarmCoin } from '@/ui/Art';
import { Avatar, Group, Monogram, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Icon, VERIFIED, VerifiedMark } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { Stage } from '@/ui/Page';
import { Confirm, Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { ApprovalSheet } from './ApprovalSheet';

export function Review({ navigation, route }: RootScreen<'Review'>) {
  const { payee, amount, note, idempotencyKey } = route.params;
  const theme = useTheme();
  const offline = useIsOffline();
  const accounts = useAccounts();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const account: LinkedAccount | undefined = accounts.data?.find((entry) =>
    chosenId ? entry.id === chosenId : entry.isDefault,
  );

  const past = usePast(payee.vpa);
  const look = past ? secondLook(amount, past) : null;

  const start = useMutation({
    mutationFn: ({ from, allowDuplicate }: { from: LinkedAccount; allowDuplicate: boolean }) =>
      // The account is part of the intent, so choosing another one makes a different payment.
      getProvider().initiatePayment({
        idempotencyKey: `${idempotencyKey}.${from.id}`.slice(0, 64).replace(/\./g, '_'),
        payeeVpa: payee.vpa,
        amount,
        note,
        accountId: from.id,
        allowDuplicate,
      }),
    onSuccess: (payment) => {
      // Ready before the next screen asks, so it opens with the amount already on it.
      queryClient.setQueryData(['payment', payment.id], payment);
      setPaymentId(payment.id);
    },
    onError: haptic.warning,
  });
  const duplicate = start.error !== null && toUpiError(start.error).code === 'DUPLICATE_SUSPECTED';
  const failure = start.error && !duplicate ? describeError(start.error) : null;
  const begin = (allowDuplicate = false) => account && start.mutate({ from: account, allowDuplicate });

  return (
    <Stage
      footer={
        <>
          {failure ? (
            <Text variant="small" color={theme.negative} align="center" accessibilityRole="alert">
              {failure.title}. {failure.body}
            </Text>
          ) : null}
          <Button
            label={`Pay ${formatPaise(amount)}`}
            onPress={() => begin()}
            loading={start.isPending}
            disabled={!account || offline}
            hint="Opens approval. Nothing is sent until you approve."
          />
        </>
      }
    >
      <View style={styles.amount}>
        <Text variant="small" muted>
          You’re paying
        </Text>
        <Money amount={amount} size={64} />
        {amount >= 1_000_00 ? (
          <Text muted align="center">
            {spellPaise(amount)}
          </Text>
        ) : null}
        {look ? (
          <View style={[styles.look, { backgroundColor: theme.sunken }]} accessibilityLiveRegion="polite">
            <Text variant="small" align="center">
              {look}
            </Text>
          </View>
        ) : null}
      </View>

      <Group>
        <Row
          leading={<Avatar name={payee.verifiedName} vpa={payee.vpa} merchant={payee.isMerchant} />}
          title={payee.verifiedName}
          detail={payee.vpa}
          label={`To ${payee.verifiedName}, name confirmed, ${payee.vpa}`}
          trailing={<VerifiedMark size={22} color={VERIFIED} on="#FFFFFF" />}
        />
        <Row
          leading={account ? <Monogram text={account.bankShort} /> : undefined}
          icon="accounts"
          title={account ? account.bankName : accounts.isError ? 'Accounts didn’t load' : 'Loading accounts'}
          detail={account ? `From ${account.maskedNumber}` : 'Paying from'}
          label={
            account
              ? `Paying from ${account.bankName}, ending ${account.maskedNumber.slice(-4)}. Change`
              : 'Choose an account'
          }
          chevron
          onPress={() => (accounts.data ? setChoosing(true) : void accounts.refetch())}
        />
        {note ? (
          <Row
            title="Note"
            trailing={
              <Text muted numberOfLines={2} style={styles.note}>
                {note}
              </Text>
            }
            label={`Note, ${note}`}
          />
        ) : null}
      </Group>
      <View style={styles.space} />
      <WarmCoin />

      <Sheet visible={choosing} onClose={() => setChoosing(false)} title="Pay from">
        <View style={styles.bleed}>
          <Group>
            {accounts.data?.map((entry) => (
              <Row
                key={entry.id}
                leading={<Monogram text={entry.bankShort} />}
                title={entry.bankName}
                detail={`${entry.maskedNumber}${entry.isDefault ? ', default' : ''}`}
                selected={entry.id === account?.id}
                trailing={entry.id === account?.id ? <Icon name="check" color={theme.ink} weight={2.6} /> : null}
                onPress={() => {
                  setChosenId(entry.id);
                  setChoosing(false);
                }}
              />
            ))}
          </Group>
        </View>
      </Sheet>
      <Confirm
        visible={duplicate}
        onClose={() => start.reset()}
        title={`Pay ${payee.verifiedName} again?`}
        body={`You sent them ${formatPaise(amount)} less than two minutes ago. Only pay if you mean to send it twice.`}
        action={`Pay ${formatPaise(amount)} again`}
        onConfirm={() => begin(true)}
        loading={start.isPending}
        cancel="Don’t pay"
      />
      <ApprovalSheet
        visible={paymentId !== null}
        onClose={() => setPaymentId(null)}
        title="Approve this payment"
        summary={
          <Text muted>
            {formatPaise(amount)} to {payee.verifiedName}
          </Text>
        }
        approveLabel={`Approve ${formatPaise(amount)}`}
        slide
        busy={false}
        onApprove={() => {
          if (!paymentId) return;
          setPaymentId(null);
          // Drops the amount and review screens, so Back can't reopen a payment already approved.
          navigation.reset({ index: 1, routes: [{ name: 'Tabs' }, { name: 'Outcome', params: { paymentId } }] });
        }}
      />
    </Stage>
  );
}

const styles = StyleSheet.create({
  amount: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: GUTTER,
    paddingVertical: 28,
  },
  look: { borderRadius: 20, paddingHorizontal: 16, paddingVertical: 9, marginTop: 14, maxWidth: 320 },
  note: { flexShrink: 1, maxWidth: '64%' },
  space: { height: 14 },
  bleed: { marginHorizontal: -GUTTER },
});
