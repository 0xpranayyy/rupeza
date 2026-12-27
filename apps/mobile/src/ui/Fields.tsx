import { useState, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { GUTTER } from '@/theme/tokens';
import { haptic } from '@/data/haptics';
import { Icon, type IconName } from './Icon';
import { Press } from './Press';
import { RoundButton } from './Button';
import { FONT, Text } from './Text';

interface FieldProps extends TextInputProps {
  label: string;
  hideLabel?: boolean;
  icon?: IconName;
  prefix?: string;
  suffix?: ReactNode;
  error?: string;
  help?: string;
}

export function Field({
  label,
  hideLabel,
  icon,
  prefix,
  suffix,
  error,
  help,
  value,
  onChangeText,
  style,
  ...rest
}: FieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      {hideLabel ? null : <Text variant="strong">{label}</Text>}
      <View
        style={[
          styles.box,
          { backgroundColor: theme.surface, borderColor: error ? theme.negative : focused ? theme.muted : theme.edge },
        ]}
      >
        {icon ? <Icon name={icon} color={theme.muted} size={22} /> : null}
        {prefix ? <Text muted>{prefix}</Text> : null}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          accessibilityLabel={label}
          accessibilityHint={error ?? help}
          placeholderTextColor={theme.muted}
          selectionColor={theme.ink}
          maxFontSizeMultiplier={1.6}
          autoCorrect={false}
          {...rest}
          onFocus={(event) => {
            setFocused(true);
            rest.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            rest.onBlur?.(event);
          }}
          style={[styles.input, styles.noRing, { color: theme.ink }, style]}
        />
        {suffix ??
          (value && onChangeText && icon === 'search' ? (
            <RoundButton
              icon="close"
              label="Clear search"
              size={32}
              fill={theme.sunken}
              onPress={() => onChangeText('')}
            />
          ) : null)}
      </View>
      {error ? (
        <Text variant="small" color={theme.negative} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : help ? (
        <Text variant="small" muted>
          {help}
        </Text>
      ) : null}
    </View>
  );
}

export function Choices<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const theme = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.choices}
      contentContainerStyle={styles.choicesInner}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Press
            key={option.value}
            quiet
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: on }}
            onPress={() => {
              haptic.tap();
              onChange(option.value);
            }}
            hitSlop={{ top: 4, bottom: 4 }}
            style={[
              styles.choice,
              { backgroundColor: on ? theme.ink : theme.surface, borderColor: on ? theme.ink : theme.edge },
            ]}
          >
            <Text
              variant="small"
              color={on ? theme.background : theme.ink}
              style={styles.choiceText}
              maxFontSizeMultiplier={1.4}
            >
              {option.label}
            </Text>
          </Press>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 54,
    borderRadius: 27,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: 20,
  },
  input: { flex: 1, fontFamily: FONT.medium, fontSize: 16.5, letterSpacing: -0.2, paddingVertical: 12, minWidth: 0 },
  noRing: Platform.select({ web: { outlineStyle: 'none' } as object, default: {} }),
  choices: { flexGrow: 0, flexShrink: 0 },
  choiceText: { fontFamily: FONT.medium },
  choicesInner: { gap: 8, paddingHorizontal: GUTTER, paddingVertical: 4 },
  choice: { minHeight: 40, borderRadius: 20, borderWidth: 1, paddingHorizontal: 15, justifyContent: 'center' },
});
