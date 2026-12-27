import { speakPaise, type LinkedAccount } from '@rupeza/core';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { describeError } from '@/data/copy';
import { BRAND, GUTTER } from '@/theme/tokens';
import { Art } from '@/ui/Art';
import { Icon } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { Press } from '@/ui/Press';
import { FONT, Text } from '@/ui/Text';
import type { useBalance } from './useBalance';

/** Dark in both themes, so the ribbon always has something to glow against. */
const CARD = { fill: '#1F1E1D', text: '#FFFFFF', muted: '#B9B5B0' };

export function AccountCard({
  account,
  balance,
}: {
  account: LinkedAccount | undefined;
  balance: ReturnType<typeof useBalance>;
}) {
  const still = useReducedMotion();
  const shown = balance.balance;
  const trouble = balance.error ? describeError(balance.error).title : null;
  return (
    <View style={styles.card}>
      <Art name="card" style={styles.art} />
      <Text variant="small" color={CARD.muted} numberOfLines={1}>
        {account ? `${account.bankName} ${account.maskedNumber}` : 'Your account'}
      </Text>
      <View
        style={styles.balance}
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={shown ? speakPaise(shown.available) : (trouble ?? 'Balance hidden')}
      >
        {shown ? (
          <Animated.View entering={still ? undefined : FadeInDown.duration(320)} style={styles.start}>
            <Money amount={shown.available} size={44} color={CARD.text} />
          </Animated.View>
        ) : trouble ? (
          <Text variant="heading" color={CARD.text} style={styles.trouble}>
            {trouble}
          </Text>
        ) : (
          <View style={styles.masked}>
            <Text variant="display" color={CARD.muted}>
              ₹
            </Text>
            {[0, 1, 2, 3, 4].map((dot) => (
              <View key={dot} style={styles.dot} />
            ))}
          </View>
        )}
      </View>
      <Press
        onPress={shown ? balance.hide : balance.ask}
        accessibilityLabel={shown ? 'Hide balance' : 'Check balance'}
        hitSlop={8}
        style={styles.reveal}
      >
        <Icon name={shown ? 'eyeOff' : 'eye'} color={BRAND.ink} size={19} />
        <Text variant="small" color={BRAND.ink} style={styles.revealText}>
          {shown ? 'Hide balance' : 'Check balance'}
        </Text>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: GUTTER,
    marginTop: 10,
    padding: 22,
    borderRadius: 32,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: CARD.fill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  art: { position: 'absolute', right: -34, top: -4, width: 366, height: 230 },
  balance: { minHeight: 56, justifyContent: 'center', marginTop: 4, marginBottom: 34 },
  start: { alignSelf: 'flex-start' },
  trouble: { maxWidth: '66%' },
  masked: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 11, height: 11, borderRadius: 6, backgroundColor: CARD.text },
  reveal: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 40,
    borderRadius: 20,
    paddingLeft: 13,
    paddingRight: 16,
    backgroundColor: '#FFFFFF',
  },
  revealText: { fontFamily: FONT.medium },
});
