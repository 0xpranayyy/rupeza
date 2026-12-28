import { isValidVpaName, TEST_HANDLE, type Vpa } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { describeError } from '@/data/copy';
import { haptic } from '@/data/haptics';
import { refreshVpas, useVpas } from '@/data/queries';
import { toast } from '@/data/toast';
import { getProvider } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Group, Notice, Row } from '@/ui/Bits';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Fields';
import { Icon } from '@/ui/Icon';
import { Page } from '@/ui/Page';
import { Sheet } from '@/ui/Sheet';
import { Failure, Skeleton } from '@/ui/States';
import { Text } from '@/ui/Text';
import { t } from '@/i18n';

export function UpiIds() {
  const theme = useTheme();
  const vpas = useVpas();
  const [open, setOpen] = useState<Vpa | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  const create = useMutation({
    mutationFn: () => getProvider().createVpa(name),
    onSuccess: () => {
      haptic.success();
      setCreating(false);
      setName('');
      void refreshVpas();
      toast(t('UPI ID created'));
    },
  });
  const change = useMutation({
    mutationFn: ({ vpa, action }: { vpa: Vpa; action: 'primary' | 'remove' }) =>
      action === 'primary' ? getProvider().setPrimaryVpa(vpa.address) : getProvider().removeVpa(vpa.address),
    onSuccess: (_result, { action }) => {
      void refreshVpas();
      toast(action === 'primary' ? t('Main UPI ID changed') : t('UPI ID removed'));
    },
    onSettled: () => setOpen(null),
  });
  const createFailure = create.error ? describeError(create.error) : null;
  const changeFailure = change.error ? describeError(change.error) : null;

  return (
    <Page
      title={t('UPI IDs')}
      intro={t('People can pay any of these. Your main one goes on your code.')}
      footer={<Button label={t('Create a UPI ID')} onPress={() => setCreating(true)} />}
    >
      {changeFailure ? (
        <View style={styles.pad}>
          <Notice icon="help" tone="bad" title={changeFailure.title} body={changeFailure.body} />
        </View>
      ) : null}
      {vpas.isPending ? <Skeleton rows={2} /> : null}
      {vpas.isError && !vpas.data ? <Failure error={vpas.error} onRetry={() => void vpas.refetch()} /> : null}
      <Group>
        {vpas.data?.map((vpa) => (
          <Row
            key={vpa.address}
            icon="at"
            title={vpa.address}
            detail={vpa.isPrimary ? t('Main UPI ID') : undefined}
            trailing={vpa.isPrimary ? <Icon name="star" filled color={theme.ink} size={20} /> : undefined}
            chevron
            onPress={() => setOpen(vpa)}
          />
        ))}
      </Group>
      <Sheet visible={open !== null} onClose={() => setOpen(null)} title={open?.address ?? ''}>
        <Button
          label={t('Copy')}
          icon="copy"
          onPress={() => {
            if (open) void Clipboard.setStringAsync(open.address).then(() => toast(t('UPI ID copied')));
            setOpen(null);
          }}
        />
        {open && !open.isPrimary ? (
          <>
            <Button
              label={t('Make it my main one')}
              kind="quiet"
              onPress={() => change.mutate({ vpa: open, action: 'primary' })}
              disabled={change.isPending}
            />
            <Button
              label={t('Remove')}
              kind="danger"
              onPress={() => change.mutate({ vpa: open, action: 'remove' })}
              disabled={change.isPending}
            />
          </>
        ) : null}
      </Sheet>
      <Sheet
        visible={creating}
        onClose={() => {
          setCreating(false);
          create.reset();
        }}
        title={t('Create a UPI ID')}
      >
        <Field
          label={t('Name')}
          hideLabel
          value={name}
          onChangeText={(text) => {
            setName(text.toLowerCase().replace(/[^a-z0-9._-]/g, ''));
            create.reset();
          }}
          placeholder="yourname"
          autoCapitalize="none"
          maxLength={30}
          suffix={<Text muted>@{TEST_HANDLE}</Text>}
          error={createFailure ? `${createFailure.title}. ${createFailure.body}` : undefined}
          help={t('At least three letters or numbers.')}
        />
        <Button
          label={t('Create')}
          onPress={() => create.mutate()}
          disabled={!isValidVpaName(name)}
          loading={create.isPending}
        />
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({ pad: { paddingHorizontal: GUTTER } });
