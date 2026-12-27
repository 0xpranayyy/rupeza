export type SchemeName = 'light' | 'dark';

/** Vermilion leads, and is the only one used on a control: the slider that sends money. */
export const BRAND = {
  paper: '#FBF9F6',
  marigold: '#FFB21E',
  vermilion: '#FA4F26',
  rani: '#FF8CCB',
  ink: '#141210',
} as const;

/** A payee's disc: lit from above, with initials in a deep shade of the same hue. */
export interface Tone {
  top: string;
  base: string;
  text: string;
}

export const TONES = {
  ember: { top: '#FFD0BF', base: '#FFA184', text: '#5E1705' },
  rose: { top: '#FFD9ED', base: '#FFA6D5', text: '#5F1540' },
  amber: { top: '#FFE7B0', base: '#FFC75F', text: '#573500' },
  sky: { top: '#D3EAFF', base: '#97CAFB', text: '#0E3A61' },
  iris: { top: '#E3DBFF', base: '#BBA9FB', text: '#2F1C73' },
  sand: { top: '#EFE9E2', base: '#D0C6BB', text: '#3D342C' },
} satisfies Record<string, Tone>;
export type ToneName = keyof typeof TONES;

export interface Theme {
  name: SchemeName;
  background: string;
  /** Groups, quiet buttons and fields: one step above the page. */
  surface: string;
  /** The lit top of a raised surface; it falls to `surface`. */
  lit: string;
  /** The main button, top to bottom. */
  solid: readonly [string, string];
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
}

export const themes: Record<SchemeName, Theme> = {
  light: {
    name: 'light',
    background: '#F5F4F1',
    surface: '#FFFFFF',
    lit: '#FFFFFF',
    solid: ['#34322F', '#161514'],
    sunken: '#EBE9E5',
    ink: '#161514',
    muted: '#66625C',
    edge: 'rgba(22,21,20,0.08)',
    line: '#CFCBC4',
    positive: '#1C7038',
    waiting: '#7D5000',
    negative: '#AE2540',
  },
  dark: {
    name: 'dark',
    background: '#141413',
    surface: '#232322',
    lit: '#2C2C2A',
    solid: ['#FFFFFF', '#E9E8E5'],
    sunken: '#0C0C0B',
    ink: '#F7F6F4',
    muted: '#9C9994',
    edge: 'rgba(255,255,255,0.075)',
    line: '#454340',
    positive: '#83E29B',
    waiting: '#FFCC6B',
    negative: '#FF9DAA',
  },
};

const PEOPLE = Object.keys(TONES) as ToneName[];

export function toneForVpa(vpa: string): ToneName {
  let hash = 22;
  for (const char of vpa) hash = (hash * 13 + char.charCodeAt(0)) >>> 0;
  return PEOPLE[(hash >>> 8) % PEOPLE.length]!;
}

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const GUTTER = 20;
export const TOUCH = 48;
