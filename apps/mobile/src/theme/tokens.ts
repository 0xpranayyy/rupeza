import type { PaymentStatus } from '@rupeza/core';
import { mix } from './color';

export type SchemeName = 'light' | 'dark';

/**
 * The five brand colours, light to dark. Vermilion leads; marigold and rani
 * travel with it as ribbons and never carry text alone.
 */
export const BRAND = {
  paper: '#FBF9F6',
  marigold: '#FFB21E',
  vermilion: '#FA4F26',
  rani: '#FF8CCB',
  ink: '#141210',
} as const;

/**
 * A scene is one hue at four depths. Pictures sit on the wash, words and
 * controls on the deep, and the single main action takes the bright.
 */
export interface Scene {
  wash: string;
  deep: string;
  raised: string;
  bright: string;
  onWash: string;
  onDeep: string;
  onBright: string;
}

/** `stone` is the failure tone: the colour drains out instead of turning alarm red. */
export type ToneName = 'vermilion' | 'rani' | 'leaf' | 'lime' | 'sky' | 'marigold' | 'stone';

const tone = (wash: string, deep: string, bright: string): Scene => ({
  wash,
  deep,
  raised: mix(deep, bright, 0.14),
  bright,
  onWash: BRAND.ink,
  onDeep: '#FFFFFF',
  onBright: mix(deep, '#000000', 0.25),
});

const LIGHT_SCENES: Record<ToneName, Scene> = {
  vermilion: tone('#FF7A50', '#A62B0C', '#FFDCCB'),
  rani: tone('#FF93CD', '#96265F', '#FFD9EE'),
  leaf: tone('#74D275', '#1F6833', '#B9FBAA'),
  lime: tone('#C9DD45', '#545D10', '#E4F970'),
  sky: tone('#74C3F8', '#1B5886', '#C9EAFF'),
  marigold: tone('#FFB92E', '#7F4D00', '#FFE49C'),
  stone: tone('#CFC5BD', '#463C38', '#F6E3DA'),
};

const night = (scene: Scene): Scene => {
  const deep = mix(scene.deep, '#0B0B0C', 0.42);
  return tone(mix(scene.wash, scene.deep, 0.42), deep, mix(scene.bright, scene.wash, 0.18));
};

const DARK_SCENES = Object.fromEntries(
  Object.entries(LIGHT_SCENES).map(([name, scene]) => [name, night(scene)]),
) as Record<ToneName, Scene>;

export interface Theme {
  name: SchemeName;
  background: string;
  surface: string;
  sunken: string;
  ink: string;
  muted: string;
  line: string;
  positive: string;
  waiting: string;
  negative: string;
  scenes: Record<ToneName, Scene>;
}

export const themes: Record<SchemeName, Theme> = {
  light: {
    name: 'light',
    background: BRAND.paper,
    surface: '#FFFFFF',
    sunken: '#F1EDE8',
    ink: BRAND.ink,
    muted: '#686159',
    line: '#D6CFC7',
    positive: '#1C7038',
    waiting: '#855600',
    negative: '#AE2540',
    scenes: LIGHT_SCENES,
  },
  dark: {
    name: 'dark',
    background: '#100E0D',
    surface: '#1D1A18',
    sunken: '#292522',
    ink: '#F8F4EF',
    muted: '#ABA39B',
    line: '#433D38',
    positive: '#83E29B',
    waiting: '#FFCC6B',
    negative: '#FF9DAA',
    scenes: DARK_SCENES,
  },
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
