import { LinearGradient } from 'expo-linear-gradient';
import { Children, type PropsWithChildren, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { simulator } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { BRAND, GUTTER, toneForVpa, TONES } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Press } from './Press';
import { Text } from './Text';

/**
 * One slice of a grouped surface. Lists that recycle rows use it directly and
 * say which end they are; everything else uses Group.
 */
export function Cell({ first, last, children }: PropsWithChildren<{ first?: boolean; last?: boolean }>) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.cell,
        { backgroundColor: theme.surface, borderColor: theme.edge },
        first && [styles.first, { borderTopColor: theme.name === 'dark' ? 'rgba(255,255,255,0.13)' : theme.edge }],
        last && styles.last,
      ]}
    >
      {first ? null : <View style={[styles.hairline, { backgroundColor: theme.edge }]} />}
      {children}
    </View>
  );
}

export function Group({ children }: PropsWithChildren) {
  const items = Children.toArray(children);
  return (
    <View>
      {items.map((item, index) => (
        <Cell key={index} first={index === 0} last={index === items.length - 1}>
          {item}
        </Cell>
      ))}
    </View>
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
  size = 44,
}: {
  name: string;
  vpa: string;
  merchant?: boolean;
  size?: number;
}) {
  const { top, base, text } = TONES[toneForVpa(vpa)];
  return (
    <LinearGradient
      colors={[top, base]}
      style={[
        styles.center,
        { width: size, height: size, borderRadius: merchant ? size * 0.32 : size / 2, borderCurve: 'continuous' },
      ]}
      accessible={false}
    >
      <Text
        variant="strong"
        color={text}
        maxFontSizeMultiplier={1}
        style={{ fontSize: size * 0.35, lineHeight: size * 0.46, letterSpacing: 0 }}
      >
        {initials(name)}
      </Text>
    </LinearGradient>
  );
}

export function Monogram({ text, size = 44, raised }: { text: string; size?: number; raised?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.center,
        {
          width: size,
          height: size,
          borderRadius: size * 0.32,
          borderCurve: 'continuous',
          borderWidth: 1,
          borderColor: theme.edge,
          backgroundColor: raised ? theme.surface : theme.sunken,
        },
      ]}
      accessible={false}
    >
      <Text
        variant="strong"
        maxFontSizeMultiplier={1}
        style={{ fontSize: size * 0.33, lineHeight: size * 0.44, letterSpacing: 0 }}
      >
        {text}
      </Text>
    </View>
  );
}

/** On every screen while the simulator is in charge, so no picture of the app can pass for a real payment. */
export function TestBadge() {
  const theme = useTheme();
  if (!simulator) return null;
  return (
    <View
      style={[styles.badge, { backgroundColor: theme.surface, borderColor: theme.edge }]}
      accessible
      accessibilityLabel="Test mode. No real money moves."
    >
      <View style={styles.badgeDot} />
      <Text variant="small" maxFontSizeMultiplier={1.3} style={styles.badgeText}>
        Test mode
      </Text>
    </View>
  );
}

interface RowProps {
  title: string;
  detail?: string;
  /** Keeps the detail to one line, for rows that must stay an even height. */
  even?: boolean;
  leading?: ReactNode;
  icon?: IconName;
  trailing?: ReactNode;
  chevron?: boolean;
  danger?: boolean;
  onPress?: () => void;
  label?: string;
  selected?: boolean;
}

export function Row({
  title,
  detail,
  even,
  leading,
  icon,
  trailing,
  chevron,
  danger,
  onPress,
  label,
  selected,
}: RowProps) {
  const theme = useTheme();
  const color = danger ? theme.negative : theme.ink;
  const content = (
    <>
      {leading ??
        (icon ? (
          <View style={styles.icon}>
            <Icon name={icon} color={danger ? color : theme.muted} />
          </View>
        ) : null)}
      <View style={styles.rowText}>
        <Text variant="strong" color={color}>
          {title}
        </Text>
        {detail ? (
          <Text variant="small" muted numberOfLines={even ? 1 : undefined}>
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

export function Heading({
  children,
  action,
  onAction,
  aside,
}: {
  children: string;
  action?: string;
  onAction?: () => void;
  aside?: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.heading}>
      <Text variant="small" accessibilityRole="header" muted style={styles.rowText}>
        {children}
      </Text>
      {aside ? (
        <Text variant="small" muted figures>
          {aside}
        </Text>
      ) : null}
      {action && onAction ? (
        <Press onPress={onAction} hitSlop={12} accessibilityLabel={`${action}, ${children}`}>
          <Text variant="small" color={theme.ink}>
            {action}
          </Text>
        </Press>
      ) : null}
    </View>
  );
}

/** A fact in a receipt: what it is, then the value. */
export function Fact({
  label,
  value,
  trailing,
  onPress,
}: {
  label: string;
  value: string;
  trailing?: ReactNode;
  onPress?: () => void;
}) {
  const content = (
    <>
      <View style={styles.rowText}>
        <Text variant="small" muted>
          {label}
        </Text>
        <Text variant="strong">{value}</Text>
      </View>
      {trailing}
    </>
  );
  if (!onPress)
    return (
      <View style={styles.row} accessible>
        {content}
      </View>
    );
  return (
    <Press give={0.985} onPress={onPress} accessibilityLabel={`${label}: ${value}. Copy`} style={styles.row}>
      {content}
    </Press>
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
  cell: { marginHorizontal: GUTTER, borderLeftWidth: 1, borderRightWidth: 1 },
  first: { borderTopWidth: 1, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderCurve: 'continuous' },
  last: { borderBottomWidth: 1, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, borderCurve: 'continuous' },
  hairline: { height: StyleSheet.hairlineWidth * 2, marginLeft: 18, marginRight: 18 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 16,
    minHeight: 30,
    paddingLeft: 10,
    paddingRight: 12,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 13, lineHeight: 18 },
  badgeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: BRAND.marigold },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 68,
  },
  icon: { width: 28, alignItems: 'center' },
  rowText: { flex: 1, gap: 1 },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: GUTTER + 6,
    paddingTop: 30,
    paddingBottom: 10,
    gap: 12,
  },
  notice: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: 24, borderCurve: 'continuous' },
  noticeText: { flex: 1, gap: 3 },
});
