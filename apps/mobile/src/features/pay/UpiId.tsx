import { isValidVpa, normalizeVpa, parseUpiQr, TEST_HANDLE } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { toast } from '@/data/toast';
import { getProvider, simulator } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Group, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Fields';
import { Icon } from '@/ui/Icon';
import { Page } from '@/ui/Page';
import { Press } from '@/ui/Press';
import { Avatar } from '@/ui/Seal';
import { Text } from '@/ui/Text';

/** Finds an address in copied text, whether it is bare, in a sentence or in a payment link. */
export function addressIn(text: string): string | null {
  const link = parseUpiQr(text.trim());
  if (link.ok) return link.value.payeeVpa;
  const found = text.match(/[\w.-]{2,}@[a-z][a-z\d]+/i)?.[0].replace(/^\.+/, '');
  return found && isValidVpa(found) ? normalizeVpa(found) : null;
}

export function UpiId({ navigation, route }: RootScreen<'UpiId'>) {
  const theme = useTheme();
  const [vpa, setVpa] = useState(route.params?.vpa ?? '');
  const find = useMutation({
    mutationFn: (address: string) => getProvider().resolvePayee(address),
    onSuccess: haptic.success,
    onError: haptic.warning,
  });
  const payee = find.data;
  const failure = find.error ? describeError(find.error) : null;
  const complete = isValidVpa(vpa);
  const needsHandle = simulator && vpa.length > 1 && !vpa.includes('@');

  // Arriving with an address means it was already typed once; look it up without asking again.
  const { mutate } = find;
  const given = route.params?.vpa;
  useEffect(() => {
    if (given) mutate(given);
  }, [given, mutate]);

  const paste = async () => {
    const text = await Clipboard.getStringAsync().catch(() => '');
    const address = addressIn(text);
    if (!address) return toast('No UPI ID on the clipboard');
    setVpa(address);
    mutate(address);
  };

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
          autoFocus={!given}
          suffix={
            vpa ? undefined : (
              <Press onPress={() => void paste()} hitSlop={12} accessibilityLabel="Paste a UPI ID">
                <Text variant="strong">Paste</Text>
              </Press>
            )
          }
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
              leading={<Avatar id={payee.vpa} name={payee.verifiedName} />}
              title={payee.verifiedName}
              detail={payee.vpa}
              trailing={<Icon name="verified" filled color={theme.verified} size={24} />}
              label={`${payee.verifiedName}, bank-verified name, ${payee.vpa}`}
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
