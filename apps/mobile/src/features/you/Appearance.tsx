import { StyleSheet, View } from 'react-native';
import { usePreferences, type Appearance as Choice } from '@/data/preferences';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Dots, Row } from '@/ui/Bits';
import { Icon } from '@/ui/Icon';
import { Page } from '@/ui/Page';

const OPTIONS: readonly { value: Choice; title: string; detail?: string }[] = [
  { value: 'system', title: 'Match my phone', detail: 'Changes when your phone does' },
  { value: 'light', title: 'Light' },
  { value: 'dark', title: 'Dark' },
];

export function Appearance() {
  const theme = useTheme();
  const { appearance, setAppearance } = usePreferences();
  return (
    <Page title="Appearance">
      {OPTIONS.map((option) => (
        <View key={option.value}>
          <Row
            title={option.title}
            detail={option.detail}
            selected={appearance === option.value}
            onPress={() => setAppearance(option.value)}
            trailing={appearance === option.value ? <Icon name="check" color={theme.ink} weight={2.6} /> : null}
          />
          <View style={styles.pad}>
            <Dots />
          </View>
        </View>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({ pad: { paddingHorizontal: GUTTER } });
