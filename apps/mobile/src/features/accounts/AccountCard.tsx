import { speakPaise, type LinkedAccount } from '@rupeza/core';
import { StyleSheet, View } from 'react-native';
import { describeError } from '@/data/copy';
import { useTheme } from '@/theme/ThemeProvider';
import { Button } from '@/ui/Button';
import { Hang } from '@/ui/Hang';
import { Money } from '@/ui/Money';
import { Text } from '@/ui/Text';
import type { useBalance } from './useBalance';

/** One account, with its balance hanging from the line once it has been asked for. */
export function AccountCard({ account, balance }: { account: LinkedAccount; balance: ReturnType<typeof useBalance> }) {
  const theme = useTheme();
  const shown = balance.balance;
  const trouble = balance.error ? describeError(balance.error).title : null;
  return (
    <Hang
      state="start"
      above={
        <>
          <Text variant="heading">{account.bankName}</Text>
          <Text variant="small" muted>
            {account.type === 'SAVINGS' ? 'Savings' : 'Current'} {account.maskedNumber}
          </Text>
        </>
      }
    >
      <View
        style={styles.balance}
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={shown ? speakPaise(shown.available) : (trouble ?? 'Balance hidden')}
      >
        {shown ? (
          <Money amount={shown.available} max={64} />
        ) : (
          <Text variant="title" color={theme.muted}>
            {trouble ?? 'Balance hidden'}
          </Text>
        )}
      </View>
      <Button
        label={shown ? 'Hide balance' : 'Check balance'}
        kind={shown ? 'quiet' : 'primary'}
        onPress={shown ? balance.hide : balance.ask}
      />
    </Hang>
  );
}

const styles = StyleSheet.create({ balance: { height: 82, justifyContent: 'center' } });
