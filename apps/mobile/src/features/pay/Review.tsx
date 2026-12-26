import { formatPaise, speakPaise, toUpiError, type LinkedAccount } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { useIsOffline } from '@/data/network';
import { useAccounts } from '@/data/queries';
import { getProvider } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, toneForVpa } from '@/theme/tokens';
import { Avatar, Monogram, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Icon, VerifiedMark } from '@/ui/Icon';
import { ScenePage } from '@/ui/Page';
import { Press } from '@/ui/Press';
import { Confirm, Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { ApprovalSheet } from './ApprovalSheet';

export function Review({ navigation, route }: RootScreen<'Review'>) {
  const { payee, amount, note, idempotencyKey } = route.params;
  const theme = useTheme();
  const scene = theme.scenes[toneForVpa(payee.vpa)];
  const offline = useIsOffline();
  const accounts = useAccounts();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const account: LinkedAccount | undefined = accounts.data?.find((entry) =>
    chosenId ? entry.id === chosenId : entry.isDefault,
  );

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
    onSuccess: (payment) => setPaymentId(payment.id),
    onError: haptic.warning,
  });
  const duplicate = start.error !== null && toUpiError(start.error).code === 'DUPLICATE_SUSPECTED';
  const failure = start.error && !duplicate ? describeError(start.error) : null;
  const begin = (allowDuplicate = false) => account && start.mutate({ from: account, allowDuplicate });

  return (
    <ScenePage
      scene={scene}
      stops={[0, 0.45, 0.6, 1]}
      footer={
        <>
          {failure ? (
            <Text variant="small" color={scene.onDeep} align="center" accessibilityRole="alert">
              {failure.title}. {failure.body}
            </Text>
          ) : null}
          <Button
            label={`Pay ${formatPaise(amount)}`}
            scene={scene}
            onPress={() => begin()}
            loading={start.isPending}
            disabled={!account || offline}
            hint="Opens approval. Nothing is sent until you approve."
          />
        </>
      }
    >
      <View style={styles.payee}>
        <Avatar name={payee.verifiedName} vpa={payee.vpa} merchant={payee.isMerchant} size={92} onScene />
        <View style={styles.name}>
          <Text variant="title" color={scene.onWash} align="center" style={styles.shrink}>
            {payee.verifiedName}
          </Text>
          <VerifiedMark size={24} color={scene.onWash} on={scene.wash} />
        </View>
        <Text color={scene.onWash} align="center">
          {payee.vpa}
        </Text>
      </View>

      <View style={styles.details}>
        <Text variant="poster" color={scene.onDeep} figures accessibilityLabel={speakPaise(amount)}>
          {formatPaise(amount)}
        </Text>
        {note ? <Text color={scene.bright}>{note}</Text> : null}
        <Press
          onPress={() => setChoosing(true)}
          disabled={!accounts.data}
          accessibilityLabel={
            account
              ? `Paying from ${account.bankName}, ending ${account.maskedNumber.slice(-4)}. Change`
              : 'Choose an account'
          }
          style={[styles.from, { backgroundColor: scene.raised }]}
        >
          <Icon name="accounts" color={scene.onDeep} />
          <View style={styles.fromText}>
            <Text variant="small" color={scene.onDeep}>
              From
            </Text>
            <Text variant="strong" color={scene.onDeep}>
              {account
                ? `${account.bankName} ${account.maskedNumber}`
                : accounts.isError
                  ? 'Accounts didn’t load'
                  : 'Loading accounts'}
            </Text>
          </View>
          <Icon name="chevron" color={scene.onDeep} size={20} />
        </Press>
      </View>

      <Sheet visible={choosing} onClose={() => setChoosing(false)} title="Pay from">
        <View style={styles.bleed}>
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
        scene={scene}
        slide
        busy={false}
        onApprove={() => {
          if (!paymentId) return;
          setPaymentId(null);
          // Drops the amount and review screens, so Back can't reopen a payment already approved.
          navigation.reset({ index: 1, routes: [{ name: 'Tabs' }, { name: 'Outcome', params: { paymentId } }] });
        }}
      />
    </ScenePage>
  );
}

const styles = StyleSheet.create({
  payee: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: GUTTER,
    paddingVertical: 12,
  },
  name: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12 },
  shrink: { flexShrink: 1 },
  details: { paddingHorizontal: GUTTER, gap: 6, paddingBottom: 16 },
  from: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 28,
    paddingHorizontal: 18,
    paddingVertical: 14,
    marginTop: 16,
  },
  fromText: { flex: 1 },
  bleed: { marginHorizontal: -GUTTER },
});
