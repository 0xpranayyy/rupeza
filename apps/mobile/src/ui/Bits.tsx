import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { simulator } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, toneForVpa, type Scene } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Press } from './Press';
import { Text } from './Text';

export function Dots({ color }: { color?: string }) {
  const theme = useTheme();
  return (
    <Svg width="100%" height={2} accessible={false}>
      <Line
        x1={1}
        y1={1}
        x2="100%"
        y2={1}
        stroke={color ?? theme.line}
        strokeWidth={1.6}
        strokeDasharray="0.1 5.5"
        strokeLinecap="round"
      />
    </Svg>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? '')
    .join('')
    .toUpperCase();

/** People are round, shops are square, so the two never read alike in a list. */
export function Avatar({
  name,
  vpa,
  merchant,
  size = 48,
  onScene,
}: {
  name: string;
  vpa: string;
  merchant?: boolean;
  size?: number;
  /** Outlined like the drawings, for when it sits on its own colour. */ onScene?: boolean;
}) {
  const theme = useTheme();
  const scene = theme.scenes[toneForVpa(vpa)];
  return (
    <View
      style={[
        styles.center,
        {
          width: size,
          height: size,
          borderRadius: merchant ? size * 0.3 : size / 2,
          backgroundColor: onScene ? scene.bright : scene.wash,
        },
        onScene && { borderWidth: 2.4, borderColor: scene.onWash },
      ]}
      accessible={false}
    >
      <Text
        variant="strong"
        color={scene.onWash}
        maxFontSizeMultiplier={1}
        style={{ fontSize: size * 0.36, lineHeight: size * 0.46 }}
      >
        {initials(name)}
      </Text>
    </View>
  );
}

export function Monogram({ text, size = 48 }: { text: string; size?: number }) {
  const theme = useTheme();
  return (
    <View
      style={[styles.center, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: theme.sunken }]}
      accessible={false}
    >
      <Text variant="strong" maxFontSizeMultiplier={1} style={{ fontSize: size * 0.34 }}>
        {text}
      </Text>
    </View>
  );
}

/** On every screen while the simulator is in charge, so no picture of the app can pass for a real payment. */
export function TestBadge({ scene, onDeep }: { scene?: Scene; onDeep?: boolean }) {
  const theme = useTheme();
  if (!simulator) return null;
  const color = scene ? (onDeep ? scene.onDeep : scene.onWash) : theme.ink;
  return (
    <View
      style={[styles.badge, { borderColor: color }]}
      accessible
      accessibilityLabel="Test mode. No real money moves."
    >
      <Text variant="small" color={color} maxFontSizeMultiplier={1.3}>
        Test mode
      </Text>
    </View>
  );
}

interface RowProps {
  title: string;
  detail?: string;
  leading?: ReactNode;
  icon?: IconName;
  trailing?: ReactNode;
  chevron?: boolean;
  danger?: boolean;
  onPress?: () => void;
  label?: string;
  selected?: boolean;
}

export function Row({ title, detail, leading, icon, trailing, chevron, danger, onPress, label, selected }: RowProps) {
  const theme = useTheme();
  const color = danger ? theme.negative : theme.ink;
  const content = (
    <>
      {leading ??
        (icon ? (
          <View style={styles.icon}>
            <Icon name={icon} color={color} />
          </View>
        ) : null)}
      <View style={styles.rowText}>
        <Text variant="strong" color={color}>
          {title}
        </Text>
        {detail ? (
          <Text variant="small" muted>
            {detail}
          </Text>
        ) : null}
      </View>
      {trailing}
      {chevron ? <Icon name="chevron" color={theme.muted} size={20} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Press
      give={0.985}
      onPress={onPress}
      accessibilityLabel={label ?? [title, detail].filter(Boolean).join(', ')}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={styles.row}
    >
      {content}
    </Press>
  );
}

export function Heading({ children, action, onAction }: { children: string; action?: string; onAction?: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.heading}>
      <Text variant="heading" style={styles.rowText}>
        {children}
      </Text>
      {action && onAction ? (
        <Press onPress={onAction} hitSlop={12} accessibilityLabel={`${action}, ${children}`}>
          <Text variant="strong" color={theme.muted}>
            {action}
          </Text>
        </Press>
      ) : null}
    </View>
  );
}

export function Notice({
  icon,
  title,
  body,
  tone = 'plain',
  action,
}: {
  icon: IconName;
  title: string;
  body?: string;
  tone?: 'plain' | 'bad';
  action?: ReactNode;
}) {
  const theme = useTheme();
  const color = tone === 'bad' ? theme.negative : theme.ink;
  return (
    <View
      style={[styles.notice, { backgroundColor: theme.sunken }]}
      accessibilityRole={tone === 'bad' ? 'alert' : undefined}
      accessibilityLiveRegion={tone === 'bad' ? 'polite' : 'none'}
    >
      <Icon name={icon} color={color} />
      <View style={styles.noticeText}>
        <Text variant="strong" color={color}>
          {title}
        </Text>
        {body ? (
          <Text variant="small" muted>
            {body}
          </Text>
        ) : null}
        {action}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  badge: { borderWidth: 1.5, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 4, borderStyle: 'dashed' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: GUTTER,
    paddingVertical: 13,
    minHeight: 68,
  },
  icon: { width: 30, alignItems: 'center' },
  rowText: { flex: 1, gap: 1 },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: GUTTER,
    paddingTop: 26,
    paddingBottom: 8,
    gap: 12,
  },
  notice: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: 22 },
  noticeText: { flex: 1, gap: 3 },
});
