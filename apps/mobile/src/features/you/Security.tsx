import * as LocalAuthentication from 'expo-local-authentication';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { haptic } from '@/data/haptics';
import { usePreferences } from '@/data/preferences';
import { useSession } from '@/data/session';
import { getProvider } from '@/providers';
import { GUTTER } from '@/theme/tokens';
import { Group, Heading, Notice, Row } from '@/ui/Bits';
import { Page } from '@/ui/Page';
import { Confirm } from '@/ui/Sheet';
import { Toggle } from '@/ui/Toggle';
import { t } from '@/i18n';

export function Security() {
  const { appLock, setAppLock } = usePreferences();
  const sync = useSession((state) => state.sync);
  const [problem, setProblem] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);

  const toggle = async (on: boolean) => {
    setProblem(null);
    const level = await LocalAuthentication.getEnrolledLevelAsync().catch(() => LocalAuthentication.SecurityLevel.NONE);
    if (level === LocalAuthentication.SecurityLevel.NONE) {
      setProblem(t('This phone has no screen lock. Set one up in Settings, then turn this on.'));
      return;
    }
    // Asked both ways, so someone holding an unlocked phone can't quietly switch it off.
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: on ? t('Turn on app lock') : t('Turn off app lock'),
    });
    if (!result.success) return;
    await setAppLock(on);
    haptic.success();
  };

  return (
    <Page title={t('Security')}>
      <Group>
        <Row
          icon="lock"
          title={t('App lock')}
          detail={t('Ask for your face, fingerprint or phone passcode when Rupeza opens')}
          trailing={<Toggle value={appLock} onChange={(on) => void toggle(on)} label={t('App lock')} />}
        />
        <Row
          icon="phone"
          title={t('Unlink this phone')}
          detail={t('UPI stops working here until you verify again')}
          danger
          onPress={() => setRemoving(true)}
        />
      </Group>
      {problem ? (
        <View style={styles.problem}>
          <Notice icon="lock" tone="bad" title={t('That didn’t work')} body={problem} />
        </View>
      ) : null}
      <Heading>{t('What Rupeza never does')}</Heading>
      <View style={styles.pad}>
        <Notice
          icon="eyeOff"
          title={t('Ask for your UPI PIN')}
          body={t('Only your bank’s secure screen will. If anyone else does, it’s a scam.')}
        />
        <Notice
          icon="at"
          title={t('Need a PIN to receive money')}
          body={t('If you’re asked for one, you’re paying, not being paid.')}
        />
      </View>
      <Confirm
        visible={removing}
        onClose={() => setRemoving(false)}
        title={t('Unlink this phone?')}
        body={t('You’ll be taken back to phone verification. Your accounts and payments stay as they are.')}
        action={t('Unlink phone')}
        danger
        loading={busy}
        onConfirm={async () => {
          setBusy(true);
          try {
            await getProvider().unbindDevice();
            await sync();
          } catch {
            setRemoving(false);
            setBusy(false);
            setProblem(t('The phone couldn’t be unlinked. Check your connection and try again.'));
          }
        }}
        cancel={t('Keep it linked')}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: GUTTER, gap: 10 },
  problem: { paddingHorizontal: GUTTER, paddingTop: 12 },
});
