import { TEST_QRS, type TestQr } from '@rupeza/core';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { queryClient } from '@/data/queries';
import { useNetwork } from '@/data/network';
import { useSession } from '@/data/session';
import { simulator } from '@/providers';
import { GUTTER } from '@/theme/tokens';
import { Dots, Heading, Row } from '@/ui/Bits';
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
  const line = (
    <View style={styles.pad}>
      <Dots />
    </View>
  );

  return (
    <Page title="Test bench" intro="Everything here is made up. Nothing reaches a bank.">
      <Row
        icon="offline"
        title="Pretend to be offline"
        detail="See how each screen copes"
        trailing={<Toggle value={simulateOffline} onChange={setSimulateOffline} label="Pretend to be offline" />}
      />
      {line}
      <Row
        icon="refresh"
        title="Start over"
        detail="Clears the made-up accounts and payments"
        danger
        onPress={() => setResetting(true)}
      />
      <Heading>Test codes</Heading>
      {TEST_QRS.map((entry) => (
        <View key={entry.id}>
          <Row icon="qr" title={entry.title} detail={entry.outcome} chevron onPress={() => setQr(entry)} />
          {line}
        </View>
      ))}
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
  pad: { paddingHorizontal: GUTTER },
  code: { alignItems: 'center', paddingBottom: 10 },
});
