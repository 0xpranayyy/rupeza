import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Picture, type PictureName } from '@/art/Scenes';
import { describeError } from '@/data/copy';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Button } from './Button';
import { Text } from './Text';

interface EmptyProps {
  picture?: PictureName;
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}

export function Empty({ picture = 'empty', title, body, action, onAction }: EmptyProps) {
  return (
    <View style={styles.empty}>
      <Picture name={picture} width={190} />
      <Text variant="heading" align="center">
        {title}
      </Text>
      <Text muted align="center">
        {body}
      </Text>
      {action && onAction ? <Button label={action} kind="quiet" onPress={onAction} style={styles.action} /> : null}
    </View>
  );
}

export function Failure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { title, body } = describeError(error);
  return <Empty picture="unplugged" title={title} body={body} action="Try again" onAction={onRetry} />;
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (!still) pulse.value = withRepeat(withTiming(0.45, { duration: 700 }), -1, true);
  }, [pulse, still]);
  const animated = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return (
    <Animated.View style={animated} accessible accessibilityLabel="Loading" accessibilityState={{ busy: true }}>
      {Array.from({ length: rows }, (_, index) => (
        <View key={index} style={styles.row}>
          <View style={[styles.disc, { backgroundColor: theme.surface }]} />
          <View style={styles.lines}>
            <View style={[styles.line, { backgroundColor: theme.surface, width: `${62 - (index % 3) * 9}%` }]} />
            <View style={[styles.line, { backgroundColor: theme.surface, width: '34%', height: 11 }]} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', paddingHorizontal: GUTTER + 12, paddingVertical: 28, gap: 6 },
  action: { marginTop: 16, minWidth: 180 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: GUTTER + 18, minHeight: 72 },
  disc: { width: 44, height: 44, borderRadius: 24 },
  lines: { flex: 1, gap: 8 },
  line: { height: 14, borderRadius: 8 },
});
