import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { useSession } from '@/data/session';
import { getProvider } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Notice } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Fields';
import { Page } from '@/ui/Page';
import { t } from '@/i18n';

export function Code({ route }: RootScreen<'Code'>) {
  const { phone, challengeId, simulatedCode } = route.params;
  const theme = useTheme();
  const [code, setCode] = useState('');
  const sync = useSession((state) => state.sync);
  const verify = useMutation({
    mutationFn: async (entered: string) => {
      await getProvider().verifyCode(challengeId, entered);
      await sync();
    },
    onSuccess: haptic.success,
    onError: () => {
      haptic.error();
      setCode('');
    },
  });
  const change = (text: string) => {
    const next = text.replace(/\D/g, '').slice(0, 6);
    setCode(next);
    if (next) verify.reset();
    if (next.length === 6 && !verify.isPending) verify.mutate(next);
  };
  const failure = verify.error ? describeError(verify.error) : null;

  return (
    <Page
      title={t('Enter the code')}
      intro={t('For {phone}', { phone: `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` })}
      footer={
        <Button
          label={t('Continue')}
          onPress={() => verify.mutate(code)}
          disabled={code.length !== 6}
          loading={verify.isPending}
        />
      }
    >
      <View style={styles.body}>
        <Field
          label={t('Six-digit code')}
          hideLabel
          value={code}
          onChangeText={change}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          autoFocus
          maxLength={6}
          placeholder="000000"
          style={styles.code}
          error={failure ? `${failure.title}. ${failure.body}` : undefined}
        />
        {simulatedCode ? (
          <Notice
            icon="flask"
            title={t('Your test code is {code}', { code: simulatedCode })}
            body={t('No SMS is sent in test mode. Never type a real bank OTP here.')}
            action={
              <Button
                label={t('Fill it in')}
                kind="quiet"
                onPress={() => change(simulatedCode)}
                style={[styles.fillIn, { backgroundColor: theme.background }]}
              />
            }
          />
        ) : null}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: GUTTER, gap: 18 },
  code: { fontSize: 28, letterSpacing: 10, paddingVertical: 14 },
  fillIn: { alignSelf: 'flex-start', minHeight: 44, paddingVertical: 8, paddingHorizontal: 20, marginTop: 10 },
});
