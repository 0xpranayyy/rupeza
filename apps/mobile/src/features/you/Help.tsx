import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Dots, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Page } from '@/ui/Page';
import { Text } from '@/ui/Text';

const ANSWERS = [
  {
    question: 'My payment is pending',
    answer:
      'The bank hasn’t confirmed it yet. Don’t pay again. Open the payment and tap Check status: it will either go through or any money taken will come back.',
  },
  {
    question: 'It failed. Did I lose money?',
    answer:
      'A failed or declined payment takes nothing. If money did leave your account, the payment shows as pending first and then refunded.',
  },
  {
    question: 'I paid the wrong person',
    answer:
      'Open the payment in Activity and tap Get help. A payment can’t be pulled back on its own: the other bank has to agree.',
  },
  {
    question: 'Someone asked for my UPI PIN',
    answer:
      'Don’t share it. Rupeza, your bank and shops never need it. You only enter a PIN on your bank’s secure screen, and never to receive money.',
  },
  {
    question: 'Is any of this real money?',
    answer: 'No. This build is a simulation with made-up banks, people and payments. It isn’t connected to UPI.',
  },
] as const;

export function Help({ navigation }: RootScreen<'Help'>) {
  const theme = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Page
      title="Help"
      footer={
        <Button label="Find a payment" kind="quiet" onPress={() => navigation.popTo('Tabs', { screen: 'Activity' })} />
      }
    >
      {ANSWERS.map(({ question, answer }) => {
        const shown = open === question;
        return (
          <View key={question}>
            <Row
              title={question}
              label={`${question}. ${shown ? 'Hide' : 'Show'} answer`}
              onPress={() => setOpen(shown ? null : question)}
              trailing={
                <View style={{ transform: [{ rotate: shown ? '45deg' : '0deg' }] }}>
                  <Icon name="plus" color={theme.ink} size={22} />
                </View>
              }
            />
            {shown ? (
              <Text muted style={styles.answer} accessibilityLiveRegion="polite">
                {answer}
              </Text>
            ) : null}
            <View style={styles.pad}>
              <Dots />
            </View>
          </View>
        );
      })}
    </Page>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: GUTTER },
  answer: { paddingHorizontal: GUTTER, paddingBottom: 18 },
});
