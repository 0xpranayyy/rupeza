import { MAX_PAYMENT, parseRupees, toUpiAmount, type Paise } from './money';
import { isValidVpa, normalizeVpa } from './vpa';

export interface UpiQr {
  payeeVpa: string;
  /** Whatever the code claims. Untrusted: show the verified name from resolvePayee instead. */
  claimedName?: string;
  amount?: Paise;
  note?: string;
  reference?: string;
  merchantCode?: string;
}

export type QrError =
  | 'EMPTY'
  | 'TOO_LONG'
  | 'NOT_UPI'
  | 'MALFORMED'
  | 'DUPLICATE_FIELD'
  | 'MISSING_PAYEE'
  | 'INVALID_PAYEE'
  | 'INVALID_AMOUNT'
  | 'UNSUPPORTED_CURRENCY';

export type QrResult = { ok: true; value: UpiQr } | { ok: false; error: QrError };

const MAX_LENGTH = 2048;

const UNSAFE_TEXT = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;

function decode(value: string): string | null {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return null;
  }
}

/** Removes control and text-direction characters that could disguise a name or note. */
export function cleanText(value: string | undefined, limit: number): string | undefined {
  const cleaned = value?.replace(UNSAFE_TEXT, '').trim().slice(0, limit);
  return cleaned || undefined;
}

export function parseUpiQr(raw: string): QrResult {
  const input = raw.trim();
  const fail = (error: QrError): QrResult => ({ ok: false, error });
  if (!input) return fail('EMPTY');
  if (input.length > MAX_LENGTH) return fail('TOO_LONG');

  const match = /^upi:\/\/pay\/?\?(.+)$/i.exec(input);
  if (!match) return fail('NOT_UPI');

  const fields = new Map<string, string>();
  for (const pair of match[1]!.split('&')) {
    if (!pair) continue;
    const at = pair.indexOf('=');
    const key = decode(at < 0 ? pair : pair.slice(0, at))?.toLowerCase();
    const value = decode(at < 0 ? '' : pair.slice(at + 1));
    if (!key || value === null) return fail('MALFORMED');
    // Two values for one field is how a tampered code hides a second payee.
    if (fields.has(key)) return fail('DUPLICATE_FIELD');
    fields.set(key, value);
  }

  const payee = fields.get('pa');
  if (!payee) return fail('MISSING_PAYEE');
  if (!isValidVpa(payee)) return fail('INVALID_PAYEE');

  const currency = fields.get('cu');
  if (currency && currency.toUpperCase() !== 'INR') return fail('UNSUPPORTED_CURRENCY');

  let amount: Paise | undefined;
  const rawAmount = fields.get('am');
  if (rawAmount) {
    const parsed = parseRupees(rawAmount);
    if (parsed === null || parsed > MAX_PAYMENT) return fail('INVALID_AMOUNT');
    // Many printed codes carry am=0 to mean "let the payer choose".
    if (parsed > 0) amount = parsed;
  }

  return {
    ok: true,
    value: {
      payeeVpa: normalizeVpa(payee),
      claimedName: cleanText(fields.get('pn'), 80),
      amount,
      note: cleanText(fields.get('tn'), 80),
      reference: cleanText(fields.get('tr'), 64),
      merchantCode: cleanText(fields.get('mc'), 4),
    },
  };
}

export function buildUpiQr(qr: {
  payeeVpa: string;
  name: string;
  amount?: Paise;
  note?: string;
  reference?: string;
}): string {
  const fields: [string, string | undefined][] = [
    ['pa', qr.payeeVpa],
    ['pn', qr.name],
    ['am', qr.amount === undefined ? undefined : toUpiAmount(qr.amount)],
    ['cu', 'INR'],
    ['tn', qr.note],
    ['tr', qr.reference],
  ];
  const query = fields
    .filter((field): field is [string, string] => Boolean(field[1]))
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
  return `upi://pay?${query}`;
}
