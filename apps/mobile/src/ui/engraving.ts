/**
 * Which seal belongs to whom. Fine lines woven into rings, as on a banknote,
 * worked out from a UPI ID so the same person always has the same one.
 *
 * The lines themselves are drawn once by `design/mint/make.js`. Drawing them on
 * the phone froze it at the worst moment, as a payment was sent. Each pattern is
 * a pair of masks, tinted with the seal's two inks and laid over each other.
 */

/** No green and nothing near red: those two only ever describe a payment. */
export const INKS = [
  ['#F7C243', '#F28A2E'],
  ['#C77BFF', '#9D86FF'],
  ['#FF8AC4', '#E766CF'],
  ['#2FC9C9', '#49B4E8'],
  ['#E0B080', '#B5845C'],
  ['#5CC8FF', '#6E7BFF'],
  ['#8F86FF', '#5C73F2'],
] as const;

export const PETALS = [5, 6, 7, 8, 9, 10, 12] as const;

export interface Seal {
  inks: readonly [string, string];
  petals: (typeof PETALS)[number];
  /** Loose or tight, on small seals. */
  tight: boolean;
}

/** Any start works; this one spreads the sample people across all seven inks. */
const START = 1002;

function hash(text: string): number {
  let value = START;
  for (let at = 0; at < text.length; at++) value = Math.imul(value ^ text.charCodeAt(at), 16777619);
  value ^= value >>> 15;
  value = Math.imul(value, 2246822519);
  return (value ^ (value >>> 13)) >>> 0;
}

export function sealOf(id: string): Seal {
  const value = hash(id.trim().toLowerCase());
  const [first, second] = INKS[value % INKS.length]!;
  return {
    inks: (value >>> 20) % 2 ? [second, first] : [first, second],
    petals: PETALS[(value >>> 8) % PETALS.length]!,
    tight: (value >>> 16) % 2 === 1,
  };
}
