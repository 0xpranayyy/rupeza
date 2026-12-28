import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { TabScreen } from '@/app/navigation';
import { usePreferences } from '@/data/preferences';
import { useSession } from '@/data/session';
import { simulator } from '@/providers';
import { Group, Row } from '@/ui/Bits';
import { Page } from '@/ui/Page';
import { Avatar } from '@/ui/Seal';
import { Confirm } from '@/ui/Sheet';
import { t } from '@/i18n';

export function You({ navigation }: TabScreen<'You'>) {
  const { profile, signOut } = useSession();
  const { appLock } = usePreferences();
  const [leaving, setLeaving] = useState(false);
  if (!profile) return null;

  return (
    <Page title={t('You')} back="none">
      <Group>
        <Row
          leading={<Avatar id={profile.phone} name={profile.name} size={56} />}
          title={profile.name}
          detail={`+91 ${profile.phone.slice(0, 5)} ${profile.phone.slice(5)}`}
          label={t('{name}. Edit your name', { name: profile.name })}
          chevron
          onPress={() => navigation.navigate('EditName')}
        />
      </Group>
      <View style={styles.group}>
        <Group>
          <Row
            icon="lock"
            title={t('Security')}
            detail={appLock ? t('App lock is on') : t('App lock is off')}
            chevron
            onPress={() => navigation.navigate('Security')}
          />
          <Row
            icon="contrast"
            title={t('Look and feel')}
            detail={t('Language, theme and sounds')}
            chevron
            onPress={() => navigation.navigate('Appearance')}
          />
          <Row
            icon="help"
            title={t('Help')}
            detail={t('Pending payments and refunds')}
            chevron
            onPress={() => navigation.navigate('Help')}
          />
          {simulator ? (
            <Row
              icon="flask"
              title={t('Test bench')}
              detail={t('Sample codes and offline mode')}
              chevron
              onPress={() => navigation.navigate('TestBench')}
            />
          ) : null}
        </Group>
      </View>
      <View style={styles.group}>
        <Group>
          <Row icon="exit" title={t('Sign out')} danger onPress={() => setLeaving(true)} />
        </Group>
      </View>
      <Confirm
        visible={leaving}
        onClose={() => setLeaving(false)}
        title={t('Sign out of Rupeza?')}
        body={t('You’ll verify your number and this phone again when you come back.')}
        action={t('Sign out')}
        danger
        onConfirm={() => void signOut()}
        cancel={t('Stay signed in')}
      />
    </Page>
  );
}

const styles = StyleSheet.create({ group: { paddingTop: 22 } });
