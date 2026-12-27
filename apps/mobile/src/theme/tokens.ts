export type SchemeName = 'light' | 'dark';

/** Marigold is the main action and nothing else. Everything on it is ink. */
export const BRAND = { marigold: '#FFB000', ink: '#17150F', paper: '#FFFFFF' } as const;

export interface Theme {
  name: SchemeName;
  background: string;
  /** Quiet buttons, fields and tiles: one flat step off the page. */
  soft: string;
  ink: string;
  muted: string;
  /** Hairlines between rows. */
  rule: string;
  /** Paid, or money in. Never anything else. */
  positive: string;
  /** Failed, or a step that removes something. Never anything else. */
  negative: string;
}

export const themes: Record<SchemeName, Theme> = {
  light: {
    name: 'light',
    background: '#FFFFFF',
    soft: '#F4F2EC',
    ink: '#17150F',
    muted: '#6B675C',
    rule: '#E6E3DA',
    positive: '#0B7A43',
    negative: '#C22A1C',
  },
  dark: {
    name: 'dark',
    background: '#12110D',
    soft: '#201E18',
    ink: '#F7F4EA',
    muted: '#A8A394',
    rule: '#2E2B23',
    positive: '#4CCB86',
    negative: '#FF7A66',
  },
};

export const GUTTER = 20;
export const TOUCH = 48;
/** The only three corners: small tiles, controls, sheets. */
export const RADIUS = { tile: 6, control: 14, sheet: 24 } as const;
/** The line that people and amounts hang from: across a screen, and on a small tile or tab. */
export const LINE = { wide: 7, strip: 5, small: 3 } as const;
