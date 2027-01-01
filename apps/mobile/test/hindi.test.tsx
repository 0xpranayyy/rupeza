import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { TEST_IDENTITIES, TEST_PAYEES, TEST_QRS } from '@rupeza/core';
import App from '../App';
import { usePreferences } from '@/data/preferences';
import { queryClient } from '@/data/queries';
import { useSession } from '@/data/session';
import { formatStamp, formatTime } from '@/data/time';
import { describeError } from '@/data/copy';
import { t } from '@/i18n';
import { hi } from '@/i18n/hi';
import { hiSamples } from '@/i18n/hi-samples';
import { simulator } from '@/providers';

jest.setTimeout(30_000);

const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
const sources = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sources(join(folder, entry.name))
      : /\.(tsx?|swift)$/.test(entry.name) && !entry.name.startsWith('hi')
        ? [readFileSync(join(folder, entry.name), 'utf8')]
        : [],
  );

beforeEach(async () => {
  await simulator!.reset();
  queryClient.clear();
  useSession.setState({ phase: 'loading', profile: null });
  usePreferences.getState().setLanguage('hi');
});
afterAll(() => usePreferences.getState().setLanguage('system'));

it('keeps every name and amount in its place', () => {
  for (const [english, hindi] of Object.entries(hi)) expect([english, holes(hindi)]).toEqual([english, holes(english)]);
});

it('is written in Hindi, apart from names and addresses', () => {
  const same = Object.entries(hi).filter(([, hindi]) => !/[\u0900-\u097F]/.test(hindi));
  expect(same.map(([english]) => english).sort()).toEqual(['UPI ID', 'UPI IDs', 'name@{handle}']);
});

// The iPhone app in `apps/ios` takes its Hindi from here too.
it('has no phrase that neither app uses', () => {
  const folders = ['../src', '../../ios/Rupeza', '../../ios/RupezaCore/Sources'].map((folder) =>
    join(__dirname, folder),
  );
  const code = [...folders.flatMap(sources), readFileSync(join(__dirname, '../App.tsx'), 'utf8')].join('\n');
  expect(Object.keys(hi).filter((phrase) => !code.includes(phrase))).toEqual([]);
});

it('covers everything the simulator says', () => {
  const said = [
    ...TEST_PAYEES.map((payee) => payee.outcome),
    ...TEST_IDENTITIES.map((person) => person.about),
    ...TEST_QRS.map((code) => code.outcome),
  ];
  expect(said.filter((text) => !hiSamples[text])).toEqual([]);
});

it('names the part of the day, so no hour is ambiguous', () => {
  const at = (hours: number) => new Date(2026, 11, 28, hours, 5).getTime();
  expect([0, 4, 12, 16, 20].map((hours) => formatTime(at(hours)))).toEqual([
    'रात 12:05',
    'सुबह 4:05',
    'दोपहर 12:05',
    'शाम 4:05',
    'रात 8:05',
  ]);
  expect(formatStamp(at(9))).toBe('28 दिसंबर 2026, सुबह 9:05');
});

it('says in Hindi that no money moved', () => {
  expect(describeError(new Error('?')).title).toBe('कुछ गड़बड़ हो गई');
  expect(t('TEST PAYMENT. No real money moved.')).toBe('टेस्ट पेमेंट। असली पैसे नहीं गए।');
});

it('pays from first launch to receipt in Hindi, and switches language from the first screen', async () => {
  const press = async (name: string | RegExp) => {
    const found = await screen.findAllByRole('button', { name });
    await act(async () => void fireEvent.press(found[found.length - 1]!));
  };
  await render(<App />);
  await press('English');
  expect(await screen.findByText('Get started')).toBeTruthy();
  await press('हिन्दी');
  await press('शुरू करें');
  await press(/55500 00001/);
  await press('कोड भर दें');
  await press('इस फ़ोन को जाँचें');
  await press(/Saffron/);
  await press(/4821/);
  await press('खाता जोड़ें');
  await press('नए व्यक्ति को भेजें');
  await press(/Tara Kulkarni/);
  for (const key of '250') await press(key);
  await press('₹250 भेजें');
  const slider = await screen.findByTestId('slide-to-approve');
  await act(async () => void fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } }));
  expect((await screen.findAllByText('पैसे पहुँचे')).length).toBeGreaterThan(0);
  expect((await screen.findAllByText('टेस्ट पेमेंट। असली पैसे नहीं गए।')).length).toBeGreaterThan(0);
});

it('stays on the same page when the language changes', async () => {
  usePreferences.getState().setLanguage('en');
  await render(<App />);
  const press = async (name: string | RegExp) => {
    const found = await screen.findAllByRole('button', { name });
    await act(async () => void fireEvent.press(found[found.length - 1]!));
  };
  await press('Get started');
  await screen.findByText('What’s your number?');
  await act(async () => usePreferences.getState().setLanguage('hi'));
  expect(await screen.findByText('आपका नंबर क्या है?')).toBeTruthy();
});
