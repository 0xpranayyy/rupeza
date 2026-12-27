import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { describeError } from '@/data/copy';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { Cell } from './Bits';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

interface EmptyProps {
  icon?: IconName;
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}

export function Empty({ icon = 'activity', title, body, action, onAction }: EmptyProps) {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <LinearGradient colors={[theme.lit, theme.surface]} style={[styles.icon, { borderColor: theme.edge }]}>
        <Icon name={icon} color={theme.ink} size={28} weight={1.7} />
      </LinearGradient>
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
  return <Empty icon="offline" title={title} body={body} action="Try again" onAction={onRetry} />;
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
        <Cell key={index} first={index === 0} last={index === rows - 1}>
          <View style={styles.row}>
            <View style={[styles.disc, { backgroundColor: theme.edge }]} />
            <View style={styles.lines}>
              <View style={[styles.line, { backgroundColor: theme.edge, width: `${62 - (index % 3) * 9}%` }]} />
              <View style={[styles.line, { backgroundColor: theme.edge, width: '34%', height: 10 }]} />
            </View>
          </View>
        </Cell>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', paddingHorizontal: GUTTER + 12, paddingVertical: 44, gap: 5 },
  icon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  action: { marginTop: 16, minWidth: 180 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, minHeight: 68 },
  disc: { width: 44, height: 44, borderRadius: 24 },
  lines: { flex: 1, gap: 8 },
  line: { height: 12, borderRadius: 6 },
});
