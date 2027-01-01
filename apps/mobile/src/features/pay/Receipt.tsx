import type { Payment } from '@rupeza/core';
import * as Clipboard from 'expo-clipboard';
import type { PropsWithChildren } from 'react';
import { Share } from 'react-native';
import { receiptText } from '@/data/copy';
import { useAccounts } from '@/data/queries';
import { formatStamp } from '@/data/time';
import { toast } from '@/data/toast';
import { Fact, Group } from '@/ui/Bits';
import { t } from '@/i18n';

const copy = async (value: string, what: string) => {
  await Clipboard.setStringAsync(value);
  toast(what);
};

export const shareReceipt = (payment: Payment) =>
  void Share.share({ message: receiptText(payment) }).catch(() => toast(t('Sharing isn’t available here')));

/** The facts of a payment, the same wherever it is shown. */
export function Receipt({ payment, bare, children }: PropsWithChildren<{ payment: Payment; bare?: boolean }>) {
  const account = useAccounts().data?.find((entry) => entry.id === payment.accountId);
  const received = payment.direction === 'RECEIVED';
  const { vpa } = payment.counterparty;
  return (
    <Group bare={bare}>
      <Fact label={t('UPI ID')} value={vpa} onCopy={() => void copy(vpa, t('UPI ID copied'))} />
      {account ? (
        <Fact
          label={received ? t('Into') : t('From')}
          value={`${account.bankName} ${account.maskedNumber.slice(-4)}`}
        />
      ) : null}
      <Fact label={t('Time')} value={formatStamp(payment.updatedAt)} />
      {payment.note ? <Fact label={t('Note')} value={payment.note} /> : null}
      {payment.bankReference ? (
        <Fact
          label={t('Test reference')}
          value={payment.bankReference}
          onCopy={() => void copy(payment.bankReference!, t('Reference copied'))}
        />
      ) : null}
      {children}
    </Group>
  );
}
