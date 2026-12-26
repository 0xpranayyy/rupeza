import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Picture, type PictureName } from '@/art/Scenes';
import { useTheme } from '@/theme/ThemeProvider';
import type { ToneName } from '@/theme/tokens';
import { Ribbons } from './Ribbons';

/** The one place colour is allowed to be loud: a picture in a frame, on an otherwise quiet screen. */
export function Artwork({
  picture,
  tone,
  width,
  brand = false,
  style,
}: {
  picture: PictureName;
  tone: ToneName;
  /** Width of the drawing. The tile fills its parent. */
  width: number;
  brand?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const colors = theme.tones[tone];
  return (
    <View style={[styles.tile, { backgroundColor: colors.wash }, style]}>
      <Ribbons tone={colors} brand={brand} />
      <View style={styles.above}>
        <Picture name={picture} width={width} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  above: { zIndex: 1 },
  tile: {
    borderRadius: 40,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
