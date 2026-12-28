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

/** The languages amounts can be said in. */
export type Tongue = 'en' | 'hi';

/** What a screen reader should say: "1,250 rupees and 50 paise". */
export function speakPaise(value: Paise, tongue: Tongue = 'en'): string {
  const fraction = Math.abs(value) % 100;
  const rupees = groupIndian(String((Math.abs(value) - fraction) / 100));
  if (tongue === 'hi') return `${rupees} ${rupees === '1' ? 'रुपया' : 'रुपये'}${fraction ? ` ${fraction} पैसे` : ''}`;
  return fraction === 0 ? `${rupees} rupees` : `${rupees} rupees and ${fraction} paise`;
}

const ONES =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const TENS = '_ _ twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
/** Hindi has its own word for every number below a hundred. Ten to a line. */
const HINDI = [
  'शून्य एक दो तीन चार पाँच छह सात आठ नौ',
  'दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस',
  'बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस',
  'तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस',
  'चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास',
  'पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ',
  'साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर',
  'सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी',
  'अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी',
  'नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे',
].flatMap((line) => line.split(' '));

const SCALES = [
  [1_00_00_000, 'crore', 'करोड़'],
  [1_00_000, 'lakh', 'लाख'],
  [1_000, 'thousand', 'हज़ार'],
  [100, 'hundred', 'सौ'],
] as const;

function words(value: number, tongue: Tongue): string {
  if (value < 100) {
    if (tongue === 'hi') return HINDI[value]!;
    if (value < 20) return ONES[value]!;
    return TENS[Math.floor(value / 10)]! + (value % 10 ? `-${ONES[value % 10]}` : '');
  }
  const [size, english, hindi] = SCALES.find(([scale]) => value >= scale)!;
  const rest = value % size;
  const name = tongue === 'hi' ? hindi : english;
  return `${words(Math.floor(value / size), tongue)} ${name}${rest ? ` ${words(rest, tongue)}` : ''}`;
}

/** The amount as it is said in India, so a slipped zero is easy to notice: "One lakh rupees". */
export function spellPaise(value: Paise, tongue: Tongue = 'en'): string {
  const fraction = Math.abs(value) % 100;
  const rupees = (Math.abs(value) - fraction) / 100;
  const said = words(rupees, tongue);
  if (tongue === 'hi')
    return `${said} ${rupees === 1 ? 'रुपया' : 'रुपये'}${fraction ? ` ${words(fraction, tongue)} ${fraction === 1 ? 'पैसा' : 'पैसे'}` : ''}`;
  const text = `${said} ${rupees === 1 ? 'rupee' : 'rupees'}${fraction ? ` ${words(fraction, tongue)} paise` : ''}`;
  return text[0]!.toUpperCase() + text.slice(1);
}
