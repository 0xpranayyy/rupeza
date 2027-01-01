export type SchemeName = 'light' | 'dark';

/** Colour belongs to people's seals. Everything that can be pressed is ink on paper, or paper on ink. */
export const BRAND = { ink: '#101110', paper: '#F6F4EC' } as const;

export interface Theme {
  name: SchemeName;
  background: string;
  /** Groups, fields and quiet buttons: one step up from the page. */
  surface: string;
  /** What floats above the page. */
  raised: string;
  ink: string;
  muted: string;
  /** Hairlines, and the edge of anything on `surface`. */
  rule: string;
  /** The main action on a screen. */
  action: string;
  onAction: string;
  /** Paid, or money in. Never anything else. */
  positive: string;
  /** Failed, or a step that removes something. Never anything else. */
  negative: string;
  /** The tick beside a name the bank has confirmed. */
  verified: string;
  /** Printed on a note, with engraving behind the words. */
  engraved?: boolean;
}

export const themes: Record<SchemeName, Theme> = {
  light: {
    name: 'light',
    background: '#F4F2EC',
    surface: '#FFFFFF',
    raised: '#FFFFFF',
    ink: '#191A17',
    muted: '#64655D',
    rule: '#E8E5DC',
    action: '#191A17',
    onAction: '#FFFFFF',
    positive: '#0B7A45',
    negative: '#C22A1C',
    verified: '#1D63C9',
  },
  dark: {
    name: 'dark',
    background: '#101110',
    surface: '#1B1D1B',
    raised: '#272A27',
    ink: '#F6F4EC',
    muted: '#A6A89F',
    rule: '#2A2D2A',
    action: '#F6F4EC',
    onAction: '#141513',
    positive: '#5FD890',
    negative: '#FF7A66',
    verified: '#8EC5FF',
  },
};

export const GUTTER = 20;
export const TOUCH = 48;
/** The only four corners: small tiles, controls, groups, sheets. */
export const RADIUS = { tile: 12, control: 20, group: 26, sheet: 32 } as const;
/** Lifts what floats. Nothing else has a shadow. */
export const FLOAT = '0 12px 30px rgba(20,18,10,0.16)';
