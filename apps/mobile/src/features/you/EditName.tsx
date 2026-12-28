import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RootScreen } from '@/app/navigation';
import { describeError } from '@/data/copy';
import { useSession } from '@/data/session';
import { toast } from '@/data/toast';
import { getProvider } from '@/providers';
import { GUTTER } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Fields';
import { Page } from '@/ui/Page';
import { t } from '@/i18n';

export function EditName({ navigation }: RootScreen<'EditName'>) {
  const { profile, setProfile } = useSession();
  const [name, setName] = useState(profile?.name ?? '');
  const save = useMutation({
    mutationFn: () => getProvider().updateName(name),
    onSuccess: (updated) => {
      setProfile(updated);
      toast(t('Name saved'));
      navigation.goBack();
    },
  });
  const failure = save.error ? describeError(save.error) : null;
  return (
    <Page
      title={t('Your name')}
      intro={t('This is what Rupeza calls you. Payees see the name your bank has.')}
      footer={
        <Button
          label={t('Save')}
          onPress={() => save.mutate()}
          disabled={!name.trim() || name.trim() === profile?.name}
          loading={save.isPending}
        />
      }
    >
      <View style={styles.pad}>
        <Field
          label={t('Name')}
          hideLabel
          value={name}
          onChangeText={setName}
          maxLength={60}
          autoComplete="name"
          textContentType="name"
          autoCapitalize="words"
          autoFocus
          error={failure ? `${failure.title}. ${failure.body}` : undefined}
        />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({ pad: { paddingHorizontal: GUTTER } });
