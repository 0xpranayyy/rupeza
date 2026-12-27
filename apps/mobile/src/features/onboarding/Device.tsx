import type { BindingStep } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { describeError } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { useSession } from '@/data/session';
import { getProvider, simulator } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Art } from '@/ui/Art';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Stage } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { useFrame } from '@/ui/useFrame';

const STEPS: readonly { step: BindingStep; label: string }[] = [
  { step: 'CHECKING_SIM', label: 'Find your SIM' },
  { step: 'SENDING_SMS', label: 'Send a verification SMS' },
  { step: 'CONFIRMING', label: 'Confirm with the bank network' },
];
const ORDER: readonly BindingStep[] = ['CHECKING_SIM', 'SENDING_SMS', 'CONFIRMING', 'BOUND'];

export function Device() {
  const theme = useTheme();
  const { width, height, short } = useFrame();
  const art = Math.max(width * 0.72, height * (short ? 0.32 : 0.42));
  const [current, setCurrent] = useState<BindingStep | null>(null);
  const { sync, signOut } = useSession();
  const bind = useMutation({
    mutationFn: async () => {
      setCurrent(null);
      await getProvider().bindDevice(setCurrent);
      await sync();
    },
    onSuccess: haptic.success,
    onError: haptic.error,
  });
  const failure = bind.error ? describeError(bind.error) : null;
  const reached = current ? ORDER.indexOf(current) : -1;

  return (
    <Stage
      onBack={() => void signOut()}
      footer={
        <Button
          label={failure ? 'Try again' : 'Verify this phone'}
          onPress={() => bind.mutate()}
          loading={bind.isPending}
        />
      }
    >
      <View style={styles.scene}>
        <Art name="device" style={{ width, height: art }} cover />
      </View>
      <View style={styles.words}>
        <Text variant="title">{failure ? failure.title : 'Tie Rupeza to this phone'}</Text>
        <Text muted accessibilityLiveRegion="polite">
          {failure
            ? failure.body
            : `Your UPI IDs will only work here, with your SIM inside.${simulator ? ' In test mode no SMS is sent.' : ''}`}
        </Text>
        <View style={styles.steps}>
          {STEPS.map(({ step, label }, index) => {
            const done = reached > index;
            const active = bind.isPending && reached === index;
            return (
              <View
                key={step}
                style={styles.step}
                accessible
                accessibilityLabel={`${label}${done ? ', done' : active ? ', in progress' : ''}`}
              >
                <View
                  style={[styles.mark, { backgroundColor: done ? theme.ink : theme.surface, borderColor: theme.edge }]}
                >
                  {done ? (
                    <Icon name="check" size={16} color={theme.background} weight={2.6} />
                  ) : active ? (
                    <ActivityIndicator size="small" color={theme.ink} />
                  ) : null}
                </View>
                <Text variant="strong" color={done || active ? theme.ink : theme.muted} style={styles.stepText}>
                  {label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </Stage>
  );
}

const styles = StyleSheet.create({
  scene: { flexGrow: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  words: { paddingHorizontal: GUTTER, gap: 6, paddingTop: 4, paddingBottom: 10 },
  steps: { gap: 10, paddingTop: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mark: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepText: { flex: 1 },
});
