import { StyleSheet } from 'react-native';
import * as Native from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { paise } from '@rupeza/core';
import { Money } from '@/ui/Money';
import { Text } from '@/ui/Text';

/** Android enlarged the space between lines past the limit set for the letters, which cut amounts in half. */
it('keeps the space between lines in step with the letters at the largest text size', async () => {
  jest.spyOn(Native, 'useWindowDimensions').mockReturnValue({ width: 360, height: 640, scale: 2, fontScale: 2 });
  await render(
    <>
      <Text maxFontSizeMultiplier={1.3}>capped</Text>
      <Text>हिन्दी</Text>
      <Money amount={paise(4000)} max={60} />
    </>,
  );
  const styleOf = (text: string) => {
    const node = screen.getByText(text);
    expect(node.props.allowFontScaling).toBe(false);
    return StyleSheet.flatten(node.props.style);
  };
  expect(styleOf('capped').fontSize).toBeCloseTo(17.5 * 1.3);
  expect(styleOf('capped').lineHeight).toBeCloseTo(25 * 1.3);
  expect(styleOf('हिन्दी').fontFamily).toBe('AnekDevanagari_400Regular');
  expect(styleOf('हिन्दी').lineHeight! / styleOf('हिन्दी').fontSize!).toBeGreaterThan(1.45);
  expect(styleOf('₹40').lineHeight).toBeCloseTo(60 * 1.08);
});
