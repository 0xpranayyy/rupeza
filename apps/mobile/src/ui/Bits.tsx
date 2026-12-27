import { Children, type PropsWithChildren, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { simulator } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, LINE, RADIUS, TOUCH } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Press } from './Press';
import { FONT, Text } from './Text';

/** One row's worth of a list, ruled off from the row above. */
export function Cell({ first, children }: PropsWithChildren<{ first?: boolean }>) {
  const theme = useTheme();
  return (
    <View>
      {first ? null : <View style={[styles.hairline, { backgroundColor: theme.rule }]} />}
      {children}
    </View>
  );
}

export function Group({ children }: PropsWithChildren) {
  return (
    <View>
      {Children.toArray(children).map((item, index) => (
        <Cell key={index} first={index === 0}>
          {item}
        </Cell>
      ))}
    </View>
  );
}

const initial = (name: string) => [...name.trim()][0]?.toUpperCase() ?? '';

/** A person or shop: their first letter, hanging from a line. */
export function Avatar({ name, size = 44, bare }: { name: string; size?: number; bare?: boolean }) {
  const theme = useTheme();
  const letter = size * 0.72;
  return (
    <View
      style={[styles.tile, { width: size, height: size, backgroundColor: theme.soft }]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {bare ? null : <View style={[styles.bar, { backgroundColor: theme.ink }]} />}
      <Text
        maxFontSizeMultiplier={1}
        style={{ fontFamily: FONT.medium, fontSize: letter, lineHeight: size, marginLeft: size * 0.16 }}
      >
        {initial(name)}
      </Text>
    </View>
  );
}

export function Monogram({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.monogram, { backgroundColor: theme.soft }]} accessible={false}>
      <Text variant="strong" maxFontSizeMultiplier={1} style={styles.monogramText}>
        {text}
      </Text>
    </View>
  );
}

/** Plain ink rather than green: a checked name is not a payment that went through. */
export function Verified({ align = 'left' }: { align?: 'left' | 'right' }) {
  const theme = useTheme();
  return (
    <View style={[styles.verified, align === 'right' && styles.right]}>
      <Icon name="verified" filled color={theme.muted} size={17} />
      <Text variant="small" muted maxFontSizeMultiplier={1.4}>
        Bank-verified name
      </Text>
    </View>
  );
}

/** On every screen while the simulator is in charge, so no picture of the app can pass for a real payment. */
export function TestBadge() {
  if (!simulator) return null;
  return (
    <View accessible accessibilityLabel="Test mode. No real money moves.">
      <Text variant="small" muted maxFontSizeMultiplier={1.3}>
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
            <Icon name={icon} color={color} />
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
      {chevron ? <Icon name="chevron" color={theme.muted} size={19} /> : null}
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
  return (
    <View style={styles.heading}>
      <Text variant="strong" accessibilityRole="header" style={styles.rowText}>
        {children}
      </Text>
      {aside ? (
        <Text variant="small" muted figures>
          {aside}
        </Text>
      ) : null}
      {action && onAction ? (
        <Press onPress={onAction} hitSlop={12} accessibilityLabel={`${action}, ${children}`}>
          <Text variant="small" muted>
            {action}
          </Text>
        </Press>
      ) : null}
    </View>
  );
}

/** A fact in a receipt: what it is on the left, the value on the right. */
export function Fact({ label, value, onCopy }: { label: string; value: string; onCopy?: () => void }) {
  const theme = useTheme();
  const content = (
    <>
      <Text variant="small" muted style={styles.factLabel}>
        {label}
      </Text>
      <Text variant="small" align="right" style={styles.factValue}>
        {value}
      </Text>
      {onCopy ? <Icon name="copy" color={theme.muted} size={19} /> : null}
    </>
  );
  if (!onCopy)
    return (
      <View style={styles.fact} accessible>
        {content}
      </View>
    );
  return (
    <Press give={0.985} onPress={onCopy} accessibilityLabel={`${label}: ${value}. Copy`} style={styles.fact}>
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
      style={[styles.notice, { backgroundColor: theme.soft }]}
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
  hairline: { height: 1, marginHorizontal: GUTTER },
  tile: { overflow: 'hidden' },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, height: LINE.small },
  monogram: { width: 44, height: 44, borderRadius: RADIUS.tile, alignItems: 'center', justifyContent: 'center' },
  monogramText: { fontSize: 15, lineHeight: 20 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  right: { justifyContent: 'flex-end' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: GUTTER,
    paddingVertical: 10,
    minHeight: 64,
  },
  icon: { width: 26, alignItems: 'center' },
  rowText: { flex: 1 },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: GUTTER,
    paddingVertical: 11,
    minHeight: TOUCH,
  },
  factLabel: { flexShrink: 0 },
  factValue: { flex: 1, fontFamily: FONT.medium },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: GUTTER,
    paddingTop: 28,
    paddingBottom: 6,
    gap: 12,
  },
  notice: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: RADIUS.control, borderCurve: 'continuous' },
  noticeText: { flex: 1, gap: 3 },
});
