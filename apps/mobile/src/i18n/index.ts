import { speakPaise, spellPaise, type Paise } from '@rupeza/core';
import { usePreferences, type LanguageChoice } from '@/data/preferences';
import { hi } from './hi';
import { hiSamples } from './hi-samples';

export type Language = 'en' | 'hi';

/**
 * The English is the key, so screens stay readable. Because a phrase must exist
 * in Hindi to be a Phrase, a missing translation is a type error.
 */
export type Phrase = keyof typeof hi;

/** Each language by its own name, so people can find theirs whatever is showing. */
export const LANGUAGES: readonly { value: Language; name: string }[] = [
  { value: 'en', name: 'English' },
  { value: 'hi', name: 'हिन्दी' },
];

const phone = (): Language => {
  try {
    return /^hi\b/i.test(Intl.DateTimeFormat().resolvedOptions().locale) ? 'hi' : 'en';
  } catch {
    return 'en';
  }
};
const settle = (choice: LanguageChoice): Language => (choice === 'system' ? phone() : choice);

export const language = (): Language => settle(usePreferences.getState().language);
export const useLanguage = (): Language => settle(usePreferences((state) => state.language));

const fill = (text: string, values?: Record<string, string | number>) =>
  values ? text.replace(/\{(\w+)\}/g, (hole, name: string) => String(values[name] ?? hole)) : text;

/** A phrase kept in a constant. Not a string, so showing it without `t` is a type error. */
export interface Unsaid {
  phrase: Phrase;
}
export const msg = (phrase: Phrase): Unsaid => ({ phrase });

export const t = (text: Phrase | Unsaid, values?: Record<string, string | number>): string => {
  const phrase = typeof text === 'string' ? text : text.phrase;
  return fill(language() === 'hi' ? hi[phrase] : phrase, values);
};

/** For the simulator's own descriptions, which live in core. Names of people and banks stay as they are. */
export const sample = (text: string): string => (language() === 'hi' ? (hiSamples[text] ?? text) : text);

export const speak = (amount: Paise): string => speakPaise(amount, language());
export const spell = (amount: Paise): string => spellPaise(amount, language());
