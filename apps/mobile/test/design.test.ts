import { formatPaise, paise, type PaymentStatus } from '@rupeza/core';
import { contrast } from '@/theme/color';
import { BRAND, themes } from '@/theme/tokens';
import { lineFor, statusColor } from '@/ui/Line';
import { fitAmount } from '@/ui/Money';
import { typeAmount } from '@/ui/Keypad';
import { formatDay, formatStamp, formatTime } from '@/data/time';

describe.each(Object.values(themes))('$name theme', (theme) => {
  it('keeps every text colour readable on every ground', () => {
    const { ink, muted, positive, negative } = theme;
    const weak = Object.entries({ ink, muted, positive, negative }).flatMap(([name, color]) =>
      [theme.background, theme.soft].filter((ground) => contrast(color, ground) < 4.5).map((ground) => [name, ground]),
    );
    expect(weak).toEqual([]);
    expect(contrast(BRAND.ink, BRAND.marigold)).toBeGreaterThan(7);
  });
  it('uses green only for paid and red only for failed', () => {
    const all: PaymentStatus[] = ['CREATED', 'AWAITING_PIN', 'PENDING', 'SUCCESS', 'FAILED', 'DECLINED', 'REVERSED'];
    const colored = (color: string) => all.filter((status) => statusColor(theme, status) === color);
    expect(colored(theme.positive)).toEqual(['SUCCESS']);
    expect(colored(theme.negative)).toEqual(['FAILED', 'DECLINED']);
  });
});

it('completes the line only when money has arrived', () => {
  expect(lineFor('SUCCESS')).toBe('paid');
  for (const status of ['CREATED', 'AWAITING_PIN', 'PENDING', 'FAILED', 'DECLINED', 'REVERSED'] as const)
    expect(lineFor(status)).not.toBe('paid');
});

it('shrinks long amounts until they fit', () => {
  expect(fitAmount('₹40', 350, 96)).toBe(96);
  // ₹99,99,999.99 on the narrowest phone we support.
  const size = fitAmount(formatPaise(paise(99_99_999_99)), 280, 96);
  expect(size).toBeGreaterThan(40);
  expect(size).toBeLessThan(62);
});

it('types only valid rupee amounts', () => {
  const type = (keys: string) =>
    [...keys].reduce((text, key) => typeAmount(text, (key === '<' ? 'back' : key) as never), '');
  expect(type('0012')).toBe('12');
  expect(type('.5')).toBe('0.5');
  expect(type('1.2.3')).toBe('1.23');
  expect(type('1.234')).toBe('1.23');
  expect(type('12345678')).toBe('123456');
  expect(type('12<<<')).toBe('');
});

it('names days the way people do', () => {
  const now = new Date(2026, 0, 15, 9, 5).getTime();
  expect(formatDay(now, now)).toBe('Today');
  expect(formatDay(new Date(2026, 0, 14, 23, 59).getTime(), now)).toBe('Yesterday');
  expect(formatDay(new Date(2026, 0, 11).getTime(), now)).toBe('Sunday');
  expect(formatDay(new Date(2025, 11, 25).getTime(), now)).toBe('25 Dec 2025');
  expect([formatTime(now), formatTime(new Date(2026, 0, 1, 0, 0).getTime())]).toEqual(['9:05 am', '12:00 am']);
});

it('dates receipts in full, so they still make sense tomorrow', () => {
  expect(formatStamp(new Date(2026, 11, 27, 18, 42).getTime())).toBe('27 Dec 2026, 6:42 pm');
});
