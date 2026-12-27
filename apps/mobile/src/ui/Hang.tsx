import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GUTTER } from '@/theme/tokens';
import { Line, type LineState } from './Line';

/** The heart of every payment screen: what it is about sits on the line, and the amount hangs from it. */
export function Hang({ state, above, children }: PropsWithChildren<{ state: LineState; above: ReactNode }>) {
  return (
    <View>
      <View style={styles.above}>{above}</View>
      <Line state={state} />
      <View style={styles.below}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  above: { minHeight: 56, paddingHorizontal: GUTTER, paddingBottom: 9, justifyContent: 'flex-end' },
  below: { paddingHorizontal: GUTTER, paddingTop: 8 },
});
