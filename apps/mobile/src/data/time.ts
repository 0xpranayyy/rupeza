import { language, t } from '@/i18n';

const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  hi: 'जनवरी फ़रवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर'.split(' '),
};
const DAYS = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  hi: 'रविवार सोमवार मंगलवार बुधवार गुरुवार शुक्रवार शनिवार'.split(' '),
};

const startOfDay = (at: number) => new Date(at).setHours(0, 0, 0, 0);

/** Hindi names the part of the day before the hour, where English says am or pm after it. */
const partOfDay = (hours: number) =>
  hours < 4 || hours >= 20 ? 'रात' : hours < 12 ? 'सुबह' : hours < 16 ? 'दोपहर' : 'शाम';

export function formatTime(at: number): string {
  const date = new Date(at);
  const hours = date.getHours();
  const clock = `${hours % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')}`;
  return language() === 'hi' ? `${partOfDay(hours)} ${clock}` : `${clock} ${hours < 12 ? 'am' : 'pm'}`;
}

export function formatDay(at: number, now = Date.now()): string {
  const days = Math.round((startOfDay(now) - startOfDay(at)) / 86_400_000);
  const date = new Date(at);
  if (days === 0) return t('Today');
  if (days === 1) return t('Yesterday');
  if (days > 1 && days < 7) return DAYS[language()][date.getDay()]!;
  const year = date.getFullYear() === new Date(now).getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${date.getDate()} ${MONTHS[language()][date.getMonth()]}${year}`;
}

export function formatMoment(at: number, now = Date.now()): string {
  return `${formatDay(at, now)}, ${formatTime(at)}`;
}

/** A time still to come, within the next day or so. Rounded up, so nobody comes back a moment too early. */
export function formatLater(at: number, now = Date.now()): string {
  const minute = Math.ceil(at / 60_000) * 60_000;
  const time = formatTime(minute);
  return startOfDay(minute) === startOfDay(now) ? t('today at {time}', { time }) : t('tomorrow at {time}', { time });
}

/** For receipts, which are read later and by other people: a full date, never "Today". */
export function formatStamp(at: number): string {
  const date = new Date(at);
  return `${date.getDate()} ${MONTHS[language()][date.getMonth()]} ${date.getFullYear()}, ${formatTime(at)}`;
}
