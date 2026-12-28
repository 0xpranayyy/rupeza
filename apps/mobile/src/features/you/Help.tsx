import { DAILY, formatPaise } from '@rupeza/core';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { useTheme } from '@/theme/ThemeProvider';
import { Group, Row, INSET } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Page } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { msg, t, type Unsaid } from '@/i18n';

const ANSWERS = [
  {
    question: msg('My payment is pending'),
    answer: msg(
      'The bank hasn’t confirmed it yet. Don’t pay again. Open the payment and tap Check status: it will either go through or any money taken will come back.',
    ),
  },
  {
    question: msg('It failed. Did I lose money?'),
    answer: msg(
      'A failed or declined payment takes nothing. If money did leave your account, the payment shows as pending first and then refunded.',
    ),
  },
  {
    question: msg('How much can I send in a day?'),
    answer: msg(
      'Up to {amount} and {count} payments in any 24 hours, counted from each payment and not from midnight. Your bank may allow less. Failed and refunded payments don’t count.',
    ),
  },
  {
    question: msg('I paid the wrong person'),
    answer: msg(
      'Open the payment in Activity and tap Get help. A payment can’t be pulled back on its own: the other bank has to agree.',
    ),
  },
  {
    question: msg('Someone asked for my UPI PIN'),
    answer: msg(
      'Don’t share it. Rupeza, your bank and shops never need it. You only enter a PIN on your bank’s secure screen, and never to receive money.',
    ),
  },
  {
    question: msg('Is any of this real money?'),
    answer: msg('No. This build is a simulation with made-up banks, people and payments. It isn’t connected to UPI.'),
  },
] as const;

export function Help({ navigation }: RootScreen<'Help'>) {
  const theme = useTheme();
  const [open, setOpen] = useState<Unsaid | null>(null);
  return (
    <Page
      title={t('Help')}
      footer={
        <Button
          label={t('Find a payment')}
          kind="quiet"
          onPress={() => navigation.popTo('Tabs', { screen: 'Activity' })}
        />
      }
    >
      <Group>
        {ANSWERS.map(({ question, answer }) => {
          const shown = open === question;
          return (
            <View key={question.phrase}>
              <Row
                title={t(question)}
                label={`${t(question)} ${shown ? t('Hide answer') : t('Show answer')}`}
                onPress={() => setOpen(shown ? null : question)}
                trailing={
                  <View style={{ transform: [{ rotate: shown ? '45deg' : '0deg' }] }}>
                    <Icon name="plus" color={theme.ink} />
                  </View>
                }
              />
              {shown ? (
                <Text muted style={styles.answer} accessibilityLiveRegion="polite">
                  {t(answer, { amount: formatPaise(DAILY.amount), count: DAILY.payments })}
                </Text>
              ) : null}
            </View>
          );
        })}
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({
  answer: { paddingHorizontal: INSET, paddingBottom: 18 },
});
