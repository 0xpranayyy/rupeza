import { isValidVpa, normalizeVpa, TEST_HANDLE } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { getProvider, simulator } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Avatar, Group, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Fields';
import { VerifiedMark } from '@/ui/Icon';
import { Page } from '@/ui/Page';
import { Text } from '@/ui/Text';

export function UpiId({ navigation }: RootScreen<'UpiId'>) {
  const theme = useTheme();
  const [vpa, setVpa] = useState('');
  const find = useMutation({
    mutationFn: (address: string) => getProvider().resolvePayee(address),
    onSuccess: haptic.success,
    onError: haptic.warning,
  });
  const payee = find.data;
  const failure = find.error ? describeError(find.error) : null;
  const complete = isValidVpa(vpa);
  const needsHandle = simulator && vpa.length > 1 && !vpa.includes('@');

  const submit = () => {
    if (payee) navigation.navigate('Amount', { payee });
    else if (complete) find.mutate(normalizeVpa(vpa));
  };

  return (
    <Page
      title="Pay a UPI ID"
      intro="We’ll show you the name on the account before you pay."
      footer={
        <Button
          label={payee ? 'Enter amount' : 'Check UPI ID'}
          onPress={submit}
          disabled={!payee && !complete}
          loading={find.isPending}
        />
      }
    >
      <View style={styles.body}>
        <Field
          label="UPI ID"
          hideLabel
          value={vpa}
          onChangeText={(text) => {
            setVpa(text.replace(/\s/g, ''));
            find.reset();
          }}
          placeholder={simulator ? `name@${TEST_HANDLE}` : 'name@bank'}
          autoCapitalize="none"
          autoComplete="off"
          keyboardType="email-address"
          returnKeyType="go"
          onSubmitEditing={submit}
          autoFocus
          error={failure ? `${failure.title}. ${failure.body}` : undefined}
        />
        {needsHandle ? (
          <Button
            label={`Add @${TEST_HANDLE}`}
            kind="quiet"
            onPress={() => setVpa(`${vpa}@${TEST_HANDLE}`)}
            style={styles.handle}
          />
        ) : null}
      </View>
      {payee ? (
        <View accessibilityLiveRegion="polite">
          <Group>
            <Row
              leading={<Avatar name={payee.verifiedName} vpa={payee.vpa} merchant={payee.isMerchant} size={56} />}
              title={payee.verifiedName}
              detail={payee.category ?? 'Name confirmed'}
              trailing={<VerifiedMark size={24} color={theme.positive} on={theme.surface} />}
            />
          </Group>
        </View>
      ) : simulator && !failure ? (
        <Text variant="small" muted style={styles.tip}>
          Try tara@{TEST_HANDLE} or monsoon.books@{TEST_HANDLE}.
        </Text>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: GUTTER, gap: 12, paddingBottom: 12 },
  handle: { alignSelf: 'flex-start', minHeight: 48, paddingVertical: 10 },
  tip: { paddingHorizontal: GUTTER },
});
