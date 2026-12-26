import { TEST_QRS, type TestQr } from '@rupeza/core';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { queryClient } from '@/data/queries';
import { useNetwork } from '@/data/network';
import { useSession } from '@/data/session';
import { simulator } from '@/providers';
import { Group, Heading, Row } from '@/ui/Bits';
import { Page } from '@/ui/Page';
import { QrCode } from '@/ui/QrCode';
import { Confirm, Sheet } from '@/ui/Sheet';
import { Toggle } from '@/ui/Toggle';
import { useFrame } from '@/ui/useFrame';

export function TestBench() {
  const { width } = useFrame();
  const { simulateOffline, setSimulateOffline } = useNetwork();
  const sync = useSession((state) => state.sync);
  const [qr, setQr] = useState<TestQr | null>(null);
  const [resetting, setResetting] = useState(false);

  return (
    <Page title="Test bench" intro="Everything here is made up. Nothing reaches a bank.">
      <Group>
        <Row
          icon="offline"
          title="Pretend to be offline"
          detail="See how each screen copes"
          trailing={<Toggle value={simulateOffline} onChange={setSimulateOffline} label="Pretend to be offline" />}
        />
        <Row
          icon="refresh"
          title="Start over"
          detail="Clears the made-up accounts and payments"
          danger
          onPress={() => setResetting(true)}
        />
      </Group>
      <Heading>Test codes</Heading>
      <Group>
        {TEST_QRS.map((entry) => (
          <Row
            key={entry.id}
            icon="qr"
            title={entry.title}
            detail={entry.outcome}
            chevron
            onPress={() => setQr(entry)}
          />
        ))}
      </Group>
      <Sheet
        visible={qr !== null}
        onClose={() => setQr(null)}
        title={qr?.title ?? ''}
        body={qr ? `${qr.outcome}. Scan it from another phone running Rupeza.` : undefined}
      >
        {qr ? (
          <View style={styles.code}>
            <QrCode value={qr.data} size={Math.min(width - 88, 300)} label={`Test code for ${qr.title}`} />
          </View>
        ) : null}
      </Sheet>
      <Confirm
        visible={resetting}
        onClose={() => setResetting(false)}
        title="Start over?"
        body="This clears every made-up account and payment on this phone and takes you back to the first screen."
        action="Start over"
        danger
        onConfirm={async () => {
          setSimulateOffline(false);
          await simulator?.reset();
          queryClient.clear();
          await sync();
        }}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  code: { alignItems: 'center', paddingBottom: 10 },
});
