import { TEST_PAYEES } from '@rupeza/core';
import { contrast } from '@/theme/color';
import { STATUS_TONE, themes, toneForVpa } from '@/theme/tokens';
import { typeAmount } from '@/ui/Keypad';
import { formatDay, formatTime } from '@/data/time';

describe.each(Object.values(themes))('$name theme', (theme) => {
  it('keeps every text colour readable on its ground', () => {
    const pairs: [string, string, string][] = [
      ['ink', theme.ink, theme.background],
      ['muted', theme.muted, theme.background],
      ['muted on sunken', theme.muted, theme.sunken],
      ['muted on surface', theme.muted, theme.surface],
      ['positive', theme.positive, theme.background],
      ['waiting', theme.waiting, theme.background],
      ['negative', theme.negative, theme.sunken],
    ];
    for (const [name, scene] of Object.entries(theme.scenes)) {
      pairs.push([`${name} on wash`, scene.onWash, scene.wash]);
      pairs.push([`${name} on deep`, scene.onDeep, scene.deep]);
      pairs.push([`${name} on raised`, scene.onDeep, scene.raised]);
      pairs.push([`${name} on bright`, scene.onBright, scene.bright]);
      pairs.push([`${name} bright on deep`, scene.bright, scene.deep]);
    }
    const weak = pairs.filter(([, text, ground]) => contrast(text, ground) < 4.5).map(([label]) => label);
    expect(weak).toEqual([]);
  });
});

it('reserves green for payments that went through', () => {
  expect(TEST_PAYEES.map((payee) => toneForVpa(payee.vpa))).not.toContain('leaf');
  expect(Object.entries(STATUS_TONE).filter(([, tone]) => tone === 'leaf')).toEqual([['SUCCESS', 'leaf']]);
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
