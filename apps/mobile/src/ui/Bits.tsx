import { Children, type PropsWithChildren, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { simulator } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER, RADIUS } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Press } from './Press';
import { FONT, Text } from './Text';
import { t } from '@/i18n';

/** From the edge of a group to what is in it. */
export const INSET = 16;

/** One row of a group. In a long list, `first` and `last` round off its ends. */
export function Cell({
  first,
  last,
  bare,
  children,
}: PropsWithChildren<{ first?: boolean; last?: boolean; bare?: boolean }>) {
  const theme = useTheme();
  if (bare)
    return (
      <View style={styles.bare}>
        <View style={[styles.hairline, { backgroundColor: theme.rule }]} />
        {children}
      </View>
    );
  return (
    <View
      style={[
        styles.cell,
        { backgroundColor: theme.surface, borderColor: theme.rule },
        first && styles.first,
        last && styles.last,
      ]}
    >
      {first ? null : <View style={[styles.hairline, { backgroundColor: theme.rule }]} />}
      {children}
    </View>
  );
}

/** `bare` rows sit straight on the page, between lines. */
export function Group({ bare, children }: PropsWithChildren<{ bare?: boolean }>) {
  const items = Children.toArray(children);
  return (
    <View>
      {items.map((item, index) => (
        <Cell key={index} bare={bare} first={index === 0} last={index === items.length - 1}>
          {item}
        </Cell>
      ))}
    </View>
  );
}

export function Monogram({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.monogram, { backgroundColor: theme.background }]} accessible={false}>
      <Text variant="strong" maxFontSizeMultiplier={1} style={styles.monogramText}>
        {text}
      </Text>
    </View>
  );
}

/** Blue rather than green: a checked name is not a payment that went through. */
export function Verified({ align = 'left' }: { align?: 'left' | 'center' }) {
  const theme = useTheme();
  return (
    <View style={[styles.verified, align === 'center' && styles.center]}>
      <Icon name="verified" filled color={theme.verified} size={17} />
      <Text variant="small" muted maxFontSizeMultiplier={1.4}>
        {t('Bank-verified name')}
      </Text>
    </View>
  );
}

/** On every screen while the simulator is in charge, so no picture of the app can pass for a real payment. */
export function TestBadge() {
  if (!simulator) return null;
  return (
    <View accessible accessibilityLabel={t('Test mode. No real money moves.')}>
      <Text variant="small" muted maxFontSizeMultiplier={1.3}>
        {t('Test mode')}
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
      <Text variant="strong" muted accessibilityRole="header" style={styles.rowText}>
        {children}
      </Text>
      {aside ? (
        <Text variant="small" muted figures>
          {aside}
        </Text>
      ) : null}
      {action && onAction ? (
        <Press onPress={onAction} hitSlop={12} accessibilityLabel={`${action}, ${children}`}>
          <Text variant="small" style={styles.action}>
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
    <Press give={0.985} onPress={onCopy} accessibilityLabel={`${label}: ${value}. ${t('Copy')}`} style={styles.fact}>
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
      style={[styles.notice, { backgroundColor: theme.surface, borderColor: theme.rule }]}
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
  // Text lines up with the page's own edge.
  bare: { marginHorizontal: GUTTER - INSET },
  cell: { marginHorizontal: GUTTER, borderLeftWidth: 1, borderRightWidth: 1, overflow: 'hidden' },
  first: { borderTopWidth: 1, borderTopLeftRadius: RADIUS.group, borderTopRightRadius: RADIUS.group, paddingTop: 4 },
  last: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: RADIUS.group,
    borderBottomRightRadius: RADIUS.group,
    paddingBottom: 4,
  },
  hairline: { height: 1, marginHorizontal: INSET },
  monogram: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  monogramText: { fontSize: 15, lineHeight: 20 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  center: { justifyContent: 'center' },
  action: { fontFamily: FONT.medium },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingHorizontal: INSET,
    paddingVertical: 10,
    minHeight: 64,
  },
  icon: { width: 26, alignItems: 'center' },
  rowText: { flex: 1 },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: INSET,
    paddingVertical: 11,
    minHeight: 44,
  },
  factLabel: { flexShrink: 0 },
  factValue: { flex: 1, fontFamily: FONT.medium },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: GUTTER + 2,
    paddingTop: 24,
    paddingBottom: 10,
    gap: 12,
  },
  notice: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderWidth: 1,
    borderRadius: RADIUS.control,
    borderCurve: 'continuous',
  },
  noticeText: { flex: 1, gap: 3 },
});
