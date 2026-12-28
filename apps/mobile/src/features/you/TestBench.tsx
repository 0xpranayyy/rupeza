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
import { sample, t } from '@/i18n';

export function TestBench() {
  const { width } = useFrame();
  const { simulateOffline, setSimulateOffline } = useNetwork();
  const sync = useSession((state) => state.sync);
  const [qr, setQr] = useState<TestQr | null>(null);
  const [resetting, setResetting] = useState(false);

  return (
    <Page title={t('Test bench')} intro={t('Everything here is made up. Nothing reaches a bank.')}>
      <Group>
        <Row
          icon="offline"
          title={t('Pretend to be offline')}
          detail={t('See how each screen copes')}
          trailing={<Toggle value={simulateOffline} onChange={setSimulateOffline} label={t('Pretend to be offline')} />}
        />
        <Row
          icon="refresh"
          title={t('Start over')}
          detail={t('Clears the made-up accounts and payments')}
          danger
          onPress={() => setResetting(true)}
        />
      </Group>
      <Heading>{t('Test codes')}</Heading>
      <Group>
        {TEST_QRS.map((entry) => (
          <Row
            key={entry.id}
            icon="qr"
            title={sample(entry.title)}
            detail={sample(entry.outcome)}
            chevron
            onPress={() => setQr(entry)}
          />
        ))}
      </Group>
      <Sheet
        visible={qr !== null}
        onClose={() => setQr(null)}
        title={qr ? sample(qr.title) : ''}
        body={
          qr ? t('{outcome}. Scan it from another phone running Rupeza.', { outcome: sample(qr.outcome) }) : undefined
        }
      >
        {qr ? (
          <View style={styles.code}>
            <QrCode
              value={qr.data}
              size={Math.min(width - 88, 300)}
              label={t('Test code for {name}', { name: sample(qr.title) })}
            />
          </View>
        ) : null}
      </Sheet>
      <Confirm
        visible={resetting}
        onClose={() => setResetting(false)}
        title={t('Start over?')}
        body={t('This clears every made-up account and payment on this phone and takes you back to the first screen.')}
        action={t('Start over')}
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
