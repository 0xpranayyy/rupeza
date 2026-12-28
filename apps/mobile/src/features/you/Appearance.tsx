import { feedback } from '@/data/feedback';
import { usePreferences, type Appearance as Choice } from '@/data/preferences';
import { useTheme } from '@/theme/ThemeProvider';
import { Group, Heading, Row } from '@/ui/Bits';
import { Icon } from '@/ui/Icon';
import { Page } from '@/ui/Page';
import { Toggle } from '@/ui/Toggle';
import { LANGUAGES, msg, t, type Unsaid } from '@/i18n';

const OPTIONS: readonly { value: Choice; title: Unsaid; detail?: Unsaid }[] = [
  { value: 'system', title: msg('Match my phone'), detail: msg('Changes when your phone does') },
  { value: 'light', title: msg('Light') },
  { value: 'dark', title: msg('Dark') },
];

export function Appearance() {
  const theme = useTheme();
  const { language, setLanguage, appearance, setAppearance, sounds, setSounds, vibration, setVibration } =
    usePreferences();
  return (
    <Page title={t('Look and feel')}>
      <Heading>{t('Language')}</Heading>
      <Group>
        {[{ value: 'system' as const, name: t('Match my phone') }, ...LANGUAGES].map((option) => (
          <Row
            key={option.value}
            title={option.name}
            selected={language === option.value}
            onPress={() => setLanguage(option.value)}
            trailing={language === option.value ? <Icon name="check" color={theme.ink} /> : null}
          />
        ))}
      </Group>
      <Heading>{t('Theme')}</Heading>
      <Group>
        {OPTIONS.map((option) => (
          <Row
            key={option.value}
            title={t(option.title)}
            detail={option.detail && t(option.detail)}
            selected={appearance === option.value}
            onPress={() => setAppearance(option.value)}
            trailing={appearance === option.value ? <Icon name="check" color={theme.ink} /> : null}
          />
        ))}
      </Group>
      <Heading>{t('Sound and touch')}</Heading>
      <Group>
        <Row
          icon="sound"
          title={t('Sounds')}
          detail={t('When a payment goes out and when it lands')}
          trailing={
            <Toggle
              label={t('Sounds')}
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
          title={t('Vibration')}
          detail={t('A light touch under your finger')}
          trailing={<Toggle label={t('Vibration')} value={vibration} onChange={setVibration} />}
        />
      </Group>
    </Page>
  );
}
