import { TEST_PAYEES } from '@rupeza/core';
import { contrast } from '@/theme/color';
import { themes, toneForVpa, TONES } from '@/theme/tokens';
import { STATUS_BADGE } from '@/ui/StatusCoin';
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
      ['negative on sunken', theme.negative, theme.sunken],
    ];
    for (const [name, tone] of Object.entries(TONES)) pairs.push([`${name} initials`, tone.text, tone.base]);
    pairs.push(['ink on lit', theme.ink, theme.lit], ['negative on lit', theme.negative, theme.lit]);
    pairs.push(
      ['main button', theme.background, theme.solid[0]],
      ['main button foot', theme.background, theme.solid[1]],
    );
    pairs.push(['ink on sunken', theme.ink, theme.sunken]);
    pairs.push(['negative on surface', theme.negative, theme.surface]);
    pairs.push(['negative on background', theme.negative, theme.background]);
    pairs.push(['waiting on sunken', theme.waiting, theme.sunken]);
    pairs.push(['positive on surface', theme.positive, theme.surface]);
    pairs.push(['waiting on surface', theme.waiting, theme.surface]);
    const weak = pairs.filter(([, text, ground]) => contrast(text, ground) < 4.5).map(([label]) => label);
    expect(weak).toEqual([]);
  });
});

it('reserves green for things that are confirmed', () => {
  const green = STATUS_BADGE.SUCCESS.fill;
  expect(Object.entries(STATUS_BADGE).filter(([, badge]) => badge.fill === green)).toHaveLength(1);
  expect(TEST_PAYEES.map((payee) => TONES[toneForVpa(payee.vpa)].base)).not.toContain(green);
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
