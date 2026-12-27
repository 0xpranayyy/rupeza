import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TabScreen } from '@/app/navigation';
import { usePreferences } from '@/data/preferences';
import { useSession } from '@/data/session';
import { simulator } from '@/providers';
import { Avatar, Group, Row } from '@/ui/Bits';
import { Page } from '@/ui/Page';
import { Confirm } from '@/ui/Sheet';
import { TAB_SPACE } from '@/ui/TabBar';

export function You({ navigation }: TabScreen<'You'>) {
  const insets = useSafeAreaInsets();
  const { profile, signOut } = useSession();
  const { appearance, appLock } = usePreferences();
  const [leaving, setLeaving] = useState(false);
  if (!profile) return null;

  return (
    <Page title="You" back="none">
      <Group>
        <Row
          leading={<Avatar name={profile.name} vpa={profile.phone} size={56} />}
          title={profile.name}
          detail={`+91 ${profile.phone.slice(0, 5)} ${profile.phone.slice(5)}`}
          label={`${profile.name}. Edit your name`}
          chevron
          onPress={() => navigation.navigate('EditName')}
        />
      </Group>
      <View style={styles.group}>
        <Group>
          <Row
            icon="lock"
            title="Security"
            detail={appLock ? 'App lock is on' : 'App lock is off'}
            chevron
            onPress={() => navigation.navigate('Security')}
          />
          <Row
            icon="contrast"
            title="Look and feel"
            detail={{ system: 'Theme, sounds and vibration', light: 'Light theme', dark: 'Dark theme' }[appearance]}
            chevron
            onPress={() => navigation.navigate('Appearance')}
          />
          <Row
            icon="help"
            title="Help"
            detail="Pending payments and refunds"
            chevron
            onPress={() => navigation.navigate('Help')}
          />
          {simulator ? (
            <Row
              icon="flask"
              title="Test bench"
              detail="Sample codes and offline mode"
              chevron
              onPress={() => navigation.navigate('TestBench')}
            />
          ) : null}
        </Group>
      </View>
      <View style={styles.group}>
        <Group>
          <Row icon="exit" title="Sign out" danger onPress={() => setLeaving(true)} />
        </Group>
      </View>
      <View style={{ height: TAB_SPACE + insets.bottom - 32 }} />
      <Confirm
        visible={leaving}
        onClose={() => setLeaving(false)}
        title="Sign out of Rupeza?"
        body="You’ll verify your number and this phone again when you come back."
        action="Sign out"
        danger
        onConfirm={() => void signOut()}
        cancel="Stay signed in"
      />
    </Page>
  );
}

const styles = StyleSheet.create({ group: { paddingTop: 22 } });
