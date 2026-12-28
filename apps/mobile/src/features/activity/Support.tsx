import { formatPaise, type IssueCategory } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { usePayment } from '@/data/queries';
import { getProvider } from '@/providers';
import { GUTTER } from '@/theme/tokens';
import { Group, Notice, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Page } from '@/ui/Page';
import { Empty } from '@/ui/States';
import { msg, t, type Unsaid } from '@/i18n';

const ISSUES: readonly { category: IssueCategory; title: Unsaid; detail: Unsaid }[] = [
  {
    category: 'NOT_RECEIVED',
    title: msg('They say it hasn’t arrived'),
    detail: msg('We’ll ask both banks where it is'),
  },
  {
    category: 'WRONG_PERSON',
    title: msg('I paid the wrong person'),
    detail: msg('Their bank has to agree to send it back'),
  },
  { category: 'AMOUNT_WRONG', title: msg('The amount is wrong'), detail: msg('You or the payee typed it differently') },
  { category: 'OTHER', title: msg('Something else'), detail: msg('We’ll look at the whole payment') },
];

export function Support({ navigation, route }: RootScreen<'Support'>) {
  const { paymentId } = route.params;
  const payment = usePayment(paymentId).data;
  const raise = useMutation({
    mutationFn: (category: IssueCategory) => getProvider().raiseIssue(paymentId, category),
    onSuccess: haptic.success,
    onError: haptic.error,
  });
  const failure = raise.error ? describeError(raise.error) : null;

  if (raise.data)
    return (
      <Page footer={<Button label={t('Back to payment')} onPress={() => navigation.goBack()} />}>
        <Empty
          icon="check"
          title={t('Test request saved')}
          body={t('Its number is {id}. No one is contacted in test mode. In the live app this goes to the bank.', {
            id: raise.data.id,
          })}
        />
      </Page>
    );

  return (
    <Page
      title={t('What went wrong?')}
      intro={
        payment
          ? t('{amount} with {name}', { amount: formatPaise(payment.amount), name: payment.counterparty.name })
          : undefined
      }
    >
      {failure ? (
        <View style={styles.pad}>
          <Notice icon="offline" tone="bad" title={failure.title} body={failure.body} />
        </View>
      ) : null}
      <Group>
        {ISSUES.map((issue) => (
          <Row
            key={issue.category}
            title={t(issue.title)}
            detail={t(issue.detail)}
            chevron
            onPress={() => !raise.isPending && raise.mutate(issue.category)}
          />
        ))}
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({ pad: { paddingHorizontal: GUTTER } });
