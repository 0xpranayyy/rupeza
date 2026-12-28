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
import { GUTTER, RADIUS } from '@/theme/tokens';
import { Cell, INSET } from './Bits';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { t } from '@/i18n';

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
      <Icon name={icon} color={theme.ink} size={34} />
      <Text variant="heading">{title}</Text>
      <Text muted>{body}</Text>
      {action && onAction ? <Button label={action} kind="quiet" onPress={onAction} style={styles.action} /> : null}
    </View>
  );
}

export function Failure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { title, body } = describeError(error);
  return <Empty icon="offline" title={title} body={body} action={t('Try again')} onAction={onRetry} />;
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
    <Animated.View style={animated} accessible accessibilityLabel={t('Loading')} accessibilityState={{ busy: true }}>
      {Array.from({ length: rows }, (_, index) => (
        <Cell key={index} first={index === 0} last={index === rows - 1}>
          <View style={styles.row}>
            <View style={[styles.face, { backgroundColor: theme.rule }]} />
            <View style={styles.lines}>
              <View style={[styles.line, { backgroundColor: theme.rule, width: `${62 - (index % 3) * 9}%` }]} />
              <View style={[styles.line, { backgroundColor: theme.rule, width: '34%', height: 10 }]} />
            </View>
            <View style={[styles.line, { backgroundColor: theme.rule, width: 58 }]} />
          </View>
        </Cell>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  empty: { paddingHorizontal: GUTTER, paddingVertical: 32, gap: 6, alignItems: 'flex-start' },
  action: { marginTop: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: INSET, minHeight: 66 },
  face: { width: 46, height: 46, borderRadius: 23 },
  lines: { flex: 1, gap: 9 },
  line: { height: 12, borderRadius: RADIUS.tile },
});
