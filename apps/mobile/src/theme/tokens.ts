import type { PaymentStatus } from '@rupeza/core';
import { mix } from './color';

export type SchemeName = 'light' | 'dark';

/**
 * The five brand colours, light to dark. Vermilion leads and is the only one
 * used on a control: the slider that sends money. The rest appear in artwork.
 */
export const BRAND = {
  paper: '#FBF9F6',
  marigold: '#FFB21E',
  vermilion: '#FA4F26',
  rani: '#FF8CCB',
  ink: '#141210',
} as const;

/**
 * Colour lives in artwork, not in the interface. A tone paints the picture tile
 * (wash, ribbons) and a payee's initials (deep, bright); controls stay graphite.
 */
export interface Tone {
  wash: string;
  deep: string;
  bright: string;
}

/** `stone` is the failure tone: the colour drains out instead of turning alarm red. */
export type ToneName = 'vermilion' | 'rani' | 'leaf' | 'lime' | 'sky' | 'marigold' | 'stone';

const LIGHT_TONES: Record<ToneName, Tone> = {
  vermilion: { wash: '#FF7A50', deep: '#8E2509', bright: '#FFDCCB' },
  rani: { wash: '#FF93CD', deep: '#85214F', bright: '#FFD9EE' },
  leaf: { wash: '#74D275', deep: '#1B5C2D', bright: '#CDF7C4' },
  lime: { wash: '#C9DD45', deep: '#485010', bright: '#EAF6A6' },
  sky: { wash: '#74C3F8', deep: '#174C74', bright: '#CFEAFC' },
  marigold: { wash: '#FFB92E', deep: '#6D4200', bright: '#FFE8B3' },
  stone: { wash: '#CFC5BD', deep: '#463C38', bright: '#EBE4DE' },
};

/** At night the pictures dim a little and the initials swap: a deep disc with bright letters. */
const DARK_TONES = Object.fromEntries(
  Object.entries(LIGHT_TONES).map(([name, tone]) => [
    name,
    { wash: mix(tone.wash, tone.deep, 0.26), deep: mix(tone.deep, '#1C1B1A', 0.45), bright: tone.bright },
  ]),
) as Record<ToneName, Tone>;

export interface Theme {
  name: SchemeName;
  background: string;
  /** Groups, quiet buttons and fields: one step above the page. */
  surface: string;
  /** Notes and wells: one step below it. */
  sunken: string;
  ink: string;
  muted: string;
  /** Hairline around raised things, and between rows. */
  edge: string;
  line: string;
  positive: string;
  waiting: string;
  negative: string;
  tones: Record<ToneName, Tone>;
}

export const themes: Record<SchemeName, Theme> = {
  light: {
    name: 'light',
    background: '#F5F4F1',
    surface: '#FFFFFF',
    sunken: '#EBE9E5',
    ink: '#161514',
    muted: '#66625C',
    edge: 'rgba(22,21,20,0.08)',
    line: '#CFCBC4',
    positive: '#1C7038',
    waiting: '#7D5000',
    negative: '#AE2540',
    tones: LIGHT_TONES,
  },
  dark: {
    name: 'dark',
    background: '#161615',
    surface: '#242423',
    sunken: '#0F0F0E',
    ink: '#F7F6F4',
    muted: '#A3A09B',
    edge: 'rgba(255,255,255,0.075)',
    line: '#4A4845',
    positive: '#83E29B',
    waiting: '#FFCC6B',
    negative: '#FF9DAA',
    tones: DARK_TONES,
  },
};

export const avatarColors = (theme: Theme, name: ToneName) => {
  const { deep, bright } = theme.tones[name];
  return theme.name === 'dark' ? { fill: deep, text: bright } : { fill: bright, text: deep };
};

/** Leaf is missing on purpose: only a payment that went through may turn green. */
const PEOPLE: readonly ToneName[] = ['rani', 'sky', 'lime', 'marigold', 'vermilion'];

/** The same address always wears the same colour, so a familiar payee looks familiar. */
export function toneForVpa(vpa: string): ToneName {
  let hash = 22;
  for (const char of vpa) hash = (hash * 13 + char.charCodeAt(0)) >>> 0;
  return PEOPLE[(hash >>> 8) % PEOPLE.length]!;
}

export const STATUS_TONE: Record<PaymentStatus, ToneName> = {
  CREATED: 'marigold',
  PENDING: 'marigold',
  SUCCESS: 'leaf',
  FAILED: 'stone',
  DECLINED: 'stone',
  REVERSED: 'sky',
};

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const GUTTER = 22;
export const TOUCH = 48;
