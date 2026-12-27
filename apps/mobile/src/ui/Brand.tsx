import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { FONT, Text } from './Text';

/** An R hanging from a line that runs on past it, the way letters hang from their headline in Hindi. */
export function Mark({ size = 28, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessible={false}>
      <Path d="M20 24H94" stroke={color} strokeWidth={12} />
      <Path d="M26 24V86M26 31H47a14.5 14.5 0 0 1 0 29H26M48 60L67 86" stroke={color} strokeWidth={12} fill="none" />
    </Svg>
  );
}

export function Wordmark({ color }: { color: string }) {
  return (
    <View style={styles.word} accessible accessibilityRole="image" accessibilityLabel="Rupeza">
      <Mark size={34} color={color} />
      <Text color={color} maxFontSizeMultiplier={1} style={styles.letters}>
        rupeza
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // The mark's own margin would push it off the gutter.
  word: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -7 },
  letters: { fontFamily: FONT.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -1 },
});
