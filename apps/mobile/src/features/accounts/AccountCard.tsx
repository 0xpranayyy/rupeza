import { type LinkedAccount } from '@rupeza/core';
import { Image, StyleSheet, View } from 'react-native';
import { describeError } from '@/data/copy';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, RADIUS } from '@/theme/tokens';
import { Icon } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { Press } from '@/ui/Press';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';
import type { useBalance } from './useBalance';
import { speak, t } from '@/i18n';

const ENGRAVING = {
  dark: require('../../../assets/mint/card-dark.webp') as number,
  light: require('../../../assets/mint/card-light.webp') as number,
};
/** Kept clear for the words and the balance, whatever its length. */
const PAD = 22;

/** One account. The whole card asks for the balance, then hides it again. */
export function AccountCard({
  account,
  balance,
}: {
  account: LinkedAccount | undefined;
  balance: ReturnType<typeof useBalance>;
}) {
  const theme = useTheme();
  const { width, short } = useFrame();
  const shown = balance.balance;
  const trouble = balance.error ? describeError(balance.error).title : null;
  return (
    <Press
      give={0.985}
      onPress={shown ? balance.hide : balance.ask}
      disabled={!account}
      accessibilityLabel={
        shown ? t('Balance {amount}. Hide balance', { amount: speak(shown.available) }) : t('Check balance')
      }
      accessibilityHint={
        account
          ? t('{bank}, ending {digits}', { bank: account.bankName, digits: account.maskedNumber.slice(-4) })
          : undefined
      }
      style={[styles.card, { height: short ? 172 : 204, backgroundColor: theme.surface, borderColor: theme.rule }]}
    >
      <Image source={ENGRAVING[theme.name]} fadeDuration={0} style={styles.engraving} accessible={false} />
      <View>
        <Text variant="strong" numberOfLines={1} maxFontSizeMultiplier={1.3} style={styles.bank}>
          {account?.bankName ?? ' '}
        </Text>
        <Text variant="small" muted maxFontSizeMultiplier={1.3}>
          {account
            ? `${account.type === 'SAVINGS' ? t('Savings') : t('Current')} ${account.maskedNumber.slice(-4)}`
            : ' '}
        </Text>
      </View>
      <View style={styles.balance} accessibilityLiveRegion="polite">
        {shown ? (
          <>
            <Text variant="small" muted maxFontSizeMultiplier={1.3}>
              {t('Balance, just now')}
            </Text>
            <Money amount={shown.available} max={46} within={width - GUTTER * 2 - PAD * 2 - 80} />
          </>
        ) : (
          <View style={styles.ask}>
            <Icon name="eye" color={theme.ink} size={24} />
            <Text variant="heading" maxFontSizeMultiplier={1.3}>
              {trouble ?? t('Check balance')}
            </Text>
          </View>
        )}
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: GUTTER,
    padding: PAD,
    paddingBottom: 16,
    borderWidth: 1,
    borderRadius: RADIUS.group,
    borderCurve: 'continuous',
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  // Runs off the corner, clear of the words on the left.
  engraving: { position: 'absolute', width: 230, height: 230, right: -84, top: -58 },
  bank: { maxWidth: '58%' },
  balance: { minHeight: 50, justifyContent: 'flex-end' },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingBottom: 6 },
});
