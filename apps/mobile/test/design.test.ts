import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatPaise, paise, type PaymentStatus } from '@rupeza/core';
import { contrast, mix } from '@/theme/color';
import { noteFor, NOTES, printOn } from '@/theme/notes';
import { themes } from '@/theme/tokens';
import { initials, sealFor, statusColor } from '@/ui/Seal';
import { INKS, sealOf } from '@/ui/engraving';
import { fitAmount } from '@/ui/Money';
import { typeAmount } from '@/ui/Keypad';
import { formatDay, formatStamp, formatTime } from '@/data/time';

describe.each(Object.values(themes))('$name theme', (theme) => {
  it('keeps every text colour readable on every ground', () => {
    const { ink, muted, positive, negative } = theme;
    const weak = Object.entries({ ink, muted, positive, negative }).flatMap(([name, color]) =>
      [theme.background, theme.surface, theme.raised]
        .filter((ground) => contrast(color, ground) < 4.5)
        .map((ground) => [name, ground]),
    );
    expect(weak).toEqual([]);
    expect(contrast(theme.onAction, theme.action)).toBeGreaterThan(7);
  });
  it('uses green only for paid and red only for failed', () => {
    const all: PaymentStatus[] = ['CREATED', 'AWAITING_PIN', 'PENDING', 'SUCCESS', 'FAILED', 'DECLINED', 'REVERSED'];
    const colored = (color: string) => all.filter((status) => statusColor(theme, status) === color);
    expect(colored(theme.positive)).toEqual(['SUCCESS']);
    expect(colored(theme.negative)).toEqual(['FAILED', 'DECLINED']);
  });
});

describe.each(Object.values(themes))('notes in the $name theme', (page) => {
  it.each(NOTES.map((note) => [formatPaise(paise(note.from)), note] as const))('are readable from %s', (_, note) => {
    const theme = printOn(note, page, page.name);
    for (const ground of [theme.background, theme.surface])
      for (const color of [theme.ink, theme.muted, theme.positive, theme.negative])
        expect(contrast(color, ground)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme.onAction, theme.action)).toBeGreaterThanOrEqual(4.5);
  });
  it('leaves the page plain until an amount is typed', () => {
    expect(printOn(noteFor(0), page, page.name)).toBe(page);
  });
});

it('prints an amount on the largest note it reaches', () => {
  const from = (rupees: number) => (noteFor(paise(Math.round(rupees * 100)))?.from ?? 0) / 100;
  expect([0.01, 19.99, 20, 49.99, 50, 100, 250, 500, 1999.99, 2000, 99_99_999.99].map(from)).toEqual([
    0.01, 0.01, 20, 20, 50, 100, 200, 500, 500, 2000, 2000,
  ]);
});

it('changes colour when a zero is added by mistake, except between two small or two very large amounts', () => {
  for (const rupees of [2, 5, 10, 20, 30, 50, 99, 100, 150, 199])
    expect(noteFor(paise(rupees * 1000))).not.toBe(noteFor(paise(rupees * 100)));
});

it('completes the seal only when money has arrived', () => {
  expect(sealFor('SUCCESS')).toBe('paid');
  for (const status of ['CREATED', 'AWAITING_PIN', 'PENDING', 'FAILED', 'DECLINED', 'REVERSED'] as const)
    expect(sealFor(status)).not.toBe('paid');
});

it('shrinks long amounts until they fit', () => {
  expect(fitAmount('₹40', 350, 96)).toBe(96);
  // ₹99,99,999.99 on the narrowest phone we support.
  const size = fitAmount(formatPaise(paise(99_99_999_99)), 280, 96);
  expect(size).toBeGreaterThan(40);
  expect(size).toBeLessThan(62);
});

it('draws amounts in a font whose characters never change width beside each other', () => {
  // Spacing rules between pairs once made ₹1,250 wider than its characters add up to, and it was cut to "₹1,2…".
  const font = readFileSync(join(__dirname, '../assets/font/RupezaNumerals.ttf'));
  const tables = Array.from({ length: font.readUInt16BE(4) }, (_, index) =>
    font.toString('latin1', 12 + index * 16, 16 + index * 16),
  );
  expect(tables).toContain('hmtx');
  expect(tables.filter((name) => ['GPOS', 'GSUB', 'kern'].includes(name))).toEqual([]);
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

it('gives everyone a seal that never changes, whatever the case of their UPI ID', () => {
  expect(sealOf('Tara@rupezatest ')).toEqual(sealOf('tara@rupezatest'));
  const seals = Array.from({ length: 200 }, (_, index) => sealOf(`person${index}@rupezatest`));
  expect(new Set(seals.map((seal) => JSON.stringify(seal))).size).toBeGreaterThan(80);
  expect(new Set(seals.map((seal) => [...seal.inks].sort().join())).size).toBe(INKS.length);
});

it.each([
  ['Meghdoot Chai', 'MC'],
  ['Venkataraghavan Subramaniam Iyer & Sons', 'VS'],
  ['Tara', 'T'],
  ['श्याम स्टोर', 'शस'],
])('shortens %s to %s', (name, short) => expect(initials(name)).toBe(short));

it('never draws a seal in an ink that could be taken for paid or failed', () => {
  for (const [from, to] of INKS)
    for (const tone of [0, 0.5, 1]) {
      const [r, g, b] = [1, 3, 5].map((at) => parseInt(mix(from, to, tone).slice(at, at + 2), 16)) as [
        number,
        number,
        number,
      ];
      expect(r - Math.max(g, b)).toBeLessThan(120);
      expect(g - Math.max(r, b)).toBeLessThan(20);
    }
});
