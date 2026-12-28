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
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Page } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { msg, t, type Unsaid } from '@/i18n';

const STEPS: readonly { step: BindingStep; label: Unsaid }[] = [
  { step: 'CHECKING_SIM', label: msg('Find your SIM') },
  { step: 'SENDING_SMS', label: msg('Send a verification SMS') },
  { step: 'CONFIRMING', label: msg('Confirm with the bank network') },
];
const ORDER: readonly BindingStep[] = ['CHECKING_SIM', 'SENDING_SMS', 'CONFIRMING', 'BOUND'];

export function Device() {
  const theme = useTheme();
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
    <Page
      title={failure ? failure.title : t('Tie Rupeza to this phone')}
      intro={
        failure
          ? failure.body
          : [
              t('Your UPI IDs will only work here, with your SIM inside.'),
              simulator && t('In test mode no SMS is sent.'),
            ]
              .filter(Boolean)
              .join(' ')
      }
      onBack={() => void signOut()}
      footer={
        <Button
          label={failure ? t('Try again') : t('Verify this phone')}
          onPress={() => bind.mutate()}
          loading={bind.isPending}
        />
      }
    >
      <View style={styles.steps}>
        {STEPS.map(({ step, label }, index) => {
          const done = reached > index;
          const active = bind.isPending && reached === index;
          return (
            <View
              key={step}
              style={styles.step}
              accessible
              accessibilityLabel={`${t(label)}${done ? `, ${t('done')}` : active ? `, ${t('in progress')}` : ''}`}
            >
              <View
                style={[
                  styles.mark,
                  { backgroundColor: done ? theme.ink : theme.surface, borderColor: done ? theme.ink : theme.muted },
                ]}
              >
                {done ? (
                  <Icon name="check" size={16} color={theme.background} />
                ) : active ? (
                  <ActivityIndicator size="small" color={theme.ink} />
                ) : null}
              </View>
              <Text variant="strong" color={done || active ? theme.ink : theme.muted} style={styles.stepText}>
                {t(label)}
              </Text>
            </View>
          );
        })}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  steps: { gap: 18, paddingHorizontal: GUTTER, paddingTop: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 30 },
  mark: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  stepText: { flex: 1 },
});
