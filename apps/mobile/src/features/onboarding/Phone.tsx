import { TEST_IDENTITIES } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError } from '@/data/copy';
import { getProvider, simulator } from '@/providers';
import { GUTTER } from '@/theme/tokens';
import { Dots, Heading, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Fields';
import { Page } from '@/ui/Page';

const pretty = (phone: string) => `${phone.slice(0, 5)} ${phone.slice(5)}`.trim();

export function Phone({ navigation }: RootScreen<'Phone'>) {
  const [phone, setPhone] = useState('');
  const request = useMutation({
    mutationFn: (number: string) => getProvider().requestCode(number),
    onSuccess: (challenge, number) => navigation.navigate('Code', { phone: number, ...challenge }),
  });
  const failure = request.error ? describeError(request.error) : null;

  return (
    <Page
      title="What’s your number?"
      intro="Use the one linked to your bank account. We’ll send a code to check it’s yours."
      footer={
        <Button
          label="Get code"
          onPress={() => request.mutate(phone)}
          disabled={phone.length !== 10}
          loading={request.isPending}
        />
      }
    >
      <View style={styles.pad}>
        <Field
          label="Mobile number"
          hideLabel
          prefix="+91"
          value={pretty(phone)}
          onChangeText={(text) => {
            request.reset();
            setPhone(text.replace(/\D/g, '').slice(0, 10));
          }}
          keyboardType="number-pad"
          textContentType="telephoneNumber"
          autoComplete="tel-national"
          placeholder="55500 00001"
          error={failure ? `${failure.title}. ${failure.body}` : undefined}
        />
      </View>
      {simulator ? (
        <>
          <Heading>Sample people</Heading>
          {TEST_IDENTITIES.map((identity) => (
            <View key={identity.phone}>
              <Row
                title={pretty(identity.phone)}
                detail={`${identity.name}. ${identity.about}`}
                chevron
                onPress={() => {
                  setPhone(identity.phone);
                  request.mutate(identity.phone);
                }}
              />
              <View style={styles.pad}>
                <Dots />
              </View>
            </View>
          ))}
        </>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({ pad: { paddingHorizontal: GUTTER } });
