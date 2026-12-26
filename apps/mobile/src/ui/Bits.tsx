import { Children, type PropsWithChildren, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { simulator } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { avatarColors, BRAND, GUTTER, toneForVpa } from '@/theme/tokens';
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
        first && styles.first,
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
  const theme = useTheme();
  const { fill, text } = avatarColors(theme, toneForVpa(vpa));
  return (
    <View
      style={[
        styles.center,
        {
          width: size,
          height: size,
          borderRadius: merchant ? size * 0.3 : size / 2,
          borderCurve: 'continuous',
          backgroundColor: fill,
        },
      ]}
      accessible={false}
    >
      <Text
        variant="strong"
        color={text}
        maxFontSizeMultiplier={1}
        style={{ fontSize: size * 0.36, lineHeight: size * 0.46 }}
      >
        {initials(name)}
      </Text>
    </View>
  );
}

export function Monogram({ text, size = 44, raised }: { text: string; size?: number; raised?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.center,
        { width: size, height: size, borderRadius: size * 0.3, backgroundColor: raised ? theme.surface : theme.sunken },
      ]}
      accessible={false}
    >
      <Text variant="strong" maxFontSizeMultiplier={1} style={{ fontSize: size * 0.34 }}>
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
      <Text variant="small" maxFontSizeMultiplier={1.3}>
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
            <Icon name={icon} color={danger ? color : theme.muted} />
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
      <Text accessibilityRole="header" muted style={styles.rowText}>
        {children}
      </Text>
      {action && onAction ? (
        <Press onPress={onAction} hitSlop={12} accessibilityLabel={`${action}, ${children}`}>
          <Text color={theme.ink}>{action}</Text>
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
  cell: { marginHorizontal: GUTTER, borderLeftWidth: 1, borderRightWidth: 1 },
  first: { borderTopWidth: 1, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderCurve: 'continuous' },
  last: { borderBottomWidth: 1, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, borderCurve: 'continuous' },
  hairline: { height: 1 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 24,
    minHeight: 40,
    paddingHorizontal: 15,
    paddingVertical: 7,
  },
  badgeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: BRAND.marigold },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 14,
    minHeight: 68,
  },
  icon: { width: 28, alignItems: 'center' },
  rowText: { flex: 1, gap: 1 },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: GUTTER + 10,
    paddingTop: 28,
    paddingBottom: 10,
    gap: 12,
  },
  notice: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: 24, borderCurve: 'continuous' },
  noticeText: { flex: 1, gap: 3 },
});
