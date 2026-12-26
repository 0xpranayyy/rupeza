import { formatPaise, type IssueCategory } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { usePayment } from '@/data/queries';
import { getProvider } from '@/providers';
import { GUTTER } from '@/theme/tokens';
import { Dots, Notice, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Page } from '@/ui/Page';
import { Empty } from '@/ui/States';

const ISSUES: readonly { category: IssueCategory; title: string; detail: string }[] = [
  { category: 'NOT_RECEIVED', title: 'They say it hasn’t arrived', detail: 'We’ll ask both banks where it is' },
  { category: 'WRONG_PERSON', title: 'I paid the wrong person', detail: 'Their bank has to agree to send it back' },
  { category: 'AMOUNT_WRONG', title: 'The amount is wrong', detail: 'You or the payee typed it differently' },
  { category: 'OTHER', title: 'Something else', detail: 'We’ll look at the whole payment' },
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
      <Page footer={<Button label="Back to payment" onPress={() => navigation.goBack()} />}>
        <Empty
          picture="paid"
          tone="leaf"
          title="Test request saved"
          body={`Its number is ${raise.data.id}. No one is contacted in test mode. In the live app this goes to the bank.`}
        />
      </Page>
    );

  return (
    <Page
      title="What went wrong?"
      intro={payment ? `${formatPaise(payment.amount)} with ${payment.counterparty.name}` : undefined}
    >
      {failure ? (
        <View style={styles.pad}>
          <Notice icon="offline" tone="bad" title={failure.title} body={failure.body} />
        </View>
      ) : null}
      {ISSUES.map((issue) => (
        <View key={issue.category}>
          <Row
            title={issue.title}
            detail={issue.detail}
            chevron
            onPress={() => !raise.isPending && raise.mutate(issue.category)}
          />
          <View style={styles.pad}>
            <Dots />
          </View>
        </View>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({ pad: { paddingHorizontal: GUTTER } });
