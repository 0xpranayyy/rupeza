import type { BindingStep } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Picture } from '@/art/Scenes';
import { describeError } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { useSession } from '@/data/session';
import { getProvider, simulator } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { ScenePage } from '@/ui/Page';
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
  const scene = theme.scenes.lime;
  const { width, short } = useFrame();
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
    <ScenePage
      scene={scene}
      onBack={() => void signOut()}
      stops={short ? [0, 0.3, 0.46, 1] : [0, 0.36, 0.54, 1]}
      footer={
        <Button
          label={failure ? 'Try again' : 'Verify this phone'}
          scene={scene}
          onPress={() => bind.mutate()}
          loading={bind.isPending}
        />
      }
    >
      <View style={styles.picture}>
        <Picture name="device" width={short ? width * 0.66 : width * 0.86} />
      </View>
      <View style={styles.words}>
        <Text variant="title" color={scene.onDeep}>
          {failure ? failure.title : 'Tie Rupeza to this phone'}
        </Text>
        <Text color={scene.bright} accessibilityLiveRegion="polite">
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
                <View style={[styles.mark, { backgroundColor: done ? scene.bright : scene.raised }]}>
                  {done ? (
                    <Icon name="check" size={18} color={scene.onBright} weight={2.8} />
                  ) : active ? (
                    <ActivityIndicator size="small" color={scene.onDeep} />
                  ) : null}
                </View>
                <Text variant="strong" color={scene.onDeep} style={styles.stepText}>
                  {label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </ScenePage>
  );
}

const styles = StyleSheet.create({
  picture: { alignItems: 'center', flexGrow: 1, justifyContent: 'center' },
  words: { paddingHorizontal: GUTTER, gap: 8, paddingBottom: 12 },
  steps: { gap: 12, paddingTop: 16 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mark: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepText: { flex: 1 },
});
