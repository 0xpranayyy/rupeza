import { mix } from './color';
import type { SchemeName, Theme } from './tokens';

/**
 * Every payment takes the colour of its size, as the notes in a wallet do. The colours follow
 * India's banknotes. Nothing else about a real note is copied.
 */
interface Note {
  /** The smallest amount, in paise, that is printed in this colour. */
  from: number;
  /** By day, the note's colour is the page. */
  tone: string;
  ink: string;
  /** By night, the page is deep and the note's colour is the ink. */
  deep: string;
  glow: string;
}

export const NOTES: readonly Note[] = [
  { from: 2000_00, tone: '#C02E7B', ink: '#FFF0F7', deep: '#2A0A1B', glow: '#FF8CC6' },
  { from: 500_00, tone: '#A9B3AC', ink: '#17201B', deep: '#151A17', glow: '#C3CEC6' },
  { from: 200_00, tone: '#FFA62B', ink: '#331C00', deep: '#251500', glow: '#FFB44D' },
  { from: 100_00, tone: '#B3A7EA', ink: '#1C1440', deep: '#17112F', glow: '#C2B8F5' },
  { from: 50_00, tone: '#58B9E8', ink: '#06222F', deep: '#051C27', glow: '#74CBF5' },
  { from: 20_00, tone: '#D3DB4B', ink: '#23260A', deep: '#191B07', glow: '#DCE45C' },
  { from: 1, tone: '#8A5A3C', ink: '#FFF3E6', deep: '#23150C', glow: '#E8B08A' },
];

/** Which note an amount is printed on. Nothing typed yet is plain paper. */
export const noteFor = (amount: number): Note | null => NOTES.find((note) => amount >= note.from) ?? null;

/**
 * The page's colours, printed on a note. One ink does everything: green and red would be lost on a
 * colour, so a result is told by its words, its icon and the engraving.
 */
export function printOn(note: Note | null, page: Theme, scheme: SchemeName): Theme {
  if (!note) return page;
  const night = scheme === 'dark';
  const ground = night ? note.deep : note.tone;
  const ink = night ? note.glow : note.ink;
  const lightInk = night || note.ink.startsWith('#FF');
  // Away from the ink, so words on it are easier to read than on the page, never harder.
  const surface = mix(ground, lightInk ? '#000000' : '#FFFFFF', 0.22);
  return {
    name: lightInk ? 'dark' : 'light',
    background: ground,
    surface,
    raised: surface,
    ink,
    muted: ink,
    rule: mix(ground, ink, 0.32),
    action: ink,
    onAction: ground,
    positive: ink,
    negative: ink,
    verified: ink,
    engraved: true,
  };
}
