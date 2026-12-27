import { feedback } from '@/data/feedback';
import { usePreferences, type Appearance as Choice } from '@/data/preferences';
import { useTheme } from '@/theme/ThemeProvider';
import { Group, Heading, Row } from '@/ui/Bits';
import { Icon } from '@/ui/Icon';
import { Page } from '@/ui/Page';
import { Toggle } from '@/ui/Toggle';

const OPTIONS: readonly { value: Choice; title: string; detail?: string }[] = [
  { value: 'system', title: 'Match my phone', detail: 'Changes when your phone does' },
  { value: 'light', title: 'Light' },
  { value: 'dark', title: 'Dark' },
];

export function Appearance() {
  const theme = useTheme();
  const { appearance, setAppearance, sounds, setSounds, vibration, setVibration } = usePreferences();
  return (
    <Page title="Look and feel">
      <Group>
        {OPTIONS.map((option) => (
          <Row
            key={option.value}
            title={option.title}
            detail={option.detail}
            selected={appearance === option.value}
            onPress={() => setAppearance(option.value)}
            trailing={appearance === option.value ? <Icon name="check" color={theme.ink} weight={2.4} /> : null}
          />
        ))}
      </Group>
      <Heading>Sound and touch</Heading>
      <Group>
        <Row
          icon="sound"
          title="Sounds"
          detail="When a payment goes out and when it lands"
          trailing={
            <Toggle
              label="Sounds"
              value={sounds}
              onChange={(on) => {
                setSounds(on);
                if (on) feedback.preview();
              }}
            />
          }
        />
        <Row
          icon="touch"
          title="Vibration"
          detail="A light touch under your finger"
          trailing={<Toggle label="Vibration" value={vibration} onChange={setVibration} />}
        />
      </Group>
    </Page>
  );
}
