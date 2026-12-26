/**
 * Money is always an integer number of paise. Rupee strings exist only at the
 * edges (keypad input, QR codes, labels) and never take part in arithmetic.
 */
export type Paise = number & { readonly __unit: 'paise' };

export const MAX_PAYMENT = 1_00_000_00 as Paise;
export const MIN_PAYMENT = 1_00 as Paise;

export function paise(value: number): Paise {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError('Money must be a safe integer number of paise');
  }
  return value as Paise;
}

/** "1250", "1250.5" and "1250.50" parse; signs, exponents, commas and a third decimal do not. */
export function parseRupees(input: string): Paise | null {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? '').padEnd(2, '0'));
  return paise(whole * 100 + fraction);
}

/** Indian digit grouping: 1234567 becomes 12,34,567. */
export function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${head},${digits.slice(-3)}`;
}

export function formatPaise(value: Paise, options: { symbol?: boolean; decimals?: 'auto' | 'always' } = {}): string {
  const { symbol = true, decimals = 'auto' } = options;
  const absolute = Math.abs(value);
  const fraction = absolute % 100;
  const whole = groupIndian(String((absolute - fraction) / 100));
  const tail = decimals === 'always' || fraction !== 0 ? `.${String(fraction).padStart(2, '0')}` : '';
  return `${value < 0 ? '−' : ''}${symbol ? '₹' : ''}${whole}${tail}`;
}

/** The form UPI links carry: rupees, two decimals, no grouping. */
export function toUpiAmount(value: Paise): string {
  const fraction = value % 100;
  return `${(value - fraction) / 100}.${String(fraction).padStart(2, '0')}`;
}

/** What a screen reader should say: "1,250 rupees and 50 paise". */
export function speakPaise(value: Paise): string {
  const fraction = Math.abs(value) % 100;
  const rupees = groupIndian(String((Math.abs(value) - fraction) / 100));
  return fraction === 0 ? `${rupees} rupees` : `${rupees} rupees and ${fraction} paise`;
}
