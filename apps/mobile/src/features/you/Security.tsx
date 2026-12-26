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
      setProblem('This phone has no screen lock. Set one up in Settings, then turn this on.');
      return;
    }
    // Asked both ways, so someone holding an unlocked phone can't quietly switch it off.
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: on ? 'Turn on app lock' : 'Turn off app lock',
    });
    if (!result.success) return;
    await setAppLock(on);
    haptic.success();
  };

  return (
    <Page title="Security">
      <Group>
        <Row
          icon="lock"
          title="App lock"
          detail="Ask for your face, fingerprint or phone passcode when Rupeza opens"
          trailing={<Toggle value={appLock} onChange={(on) => void toggle(on)} label="App lock" />}
        />
        <Row
          icon="phone"
          title="Unlink this phone"
          detail="UPI stops working here until you verify again"
          danger
          onPress={() => setRemoving(true)}
        />
      </Group>
      {problem ? (
        <View style={styles.problem}>
          <Notice icon="lock" tone="bad" title="That didn’t work" body={problem} />
        </View>
      ) : null}
      <Heading>What Rupeza never does</Heading>
      <View style={styles.pad}>
        <Notice
          icon="eyeOff"
          title="Ask for your UPI PIN"
          body="Only your bank’s secure screen will. If anyone else does, it’s a scam."
        />
        <Notice
          icon="at"
          title="Need a PIN to receive money"
          body="If you’re asked for one, you’re paying, not being paid."
        />
      </View>
      <Confirm
        visible={removing}
        onClose={() => setRemoving(false)}
        title="Unlink this phone?"
        body="You’ll be taken back to phone verification. Your accounts and payments stay as they are."
        action="Unlink phone"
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
            setProblem('The phone couldn’t be unlinked. Check your connection and try again.');
          }
        }}
        cancel="Keep it linked"
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: GUTTER, gap: 10 },
  problem: { paddingHorizontal: GUTTER, paddingTop: 12 },
});
