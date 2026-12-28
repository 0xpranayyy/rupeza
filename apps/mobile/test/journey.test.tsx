import { paise, UpiError } from '@rupeza/core';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../App';
import { useNetwork } from '@/data/network';
import { queryClient } from '@/data/queries';
import { useSession } from '@/data/session';
import { simulator } from '@/providers';

jest.setTimeout(30_000);

const press = async (name: string | RegExp) => {
  const matches = await screen.findAllByRole('button', { name });
  await act(async () => void fireEvent.press(matches[matches.length - 1]!));
};
const see = async (text: string | RegExp) => expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);

async function setUp(person: RegExp, bank: RegExp, account: RegExp) {
  await render(<App />);
  await press('Get started');
  await press(person);
  await press('Fill it in');
  await press('Verify this phone');
  await press(bank);
  await press(account);
  await press('Link account');
  await see('Recent payments');
}

async function pay(payee: RegExp, keys: string) {
  await press('Pay someone new');
  await act(async () => void fireEvent.changeText(await screen.findByPlaceholderText('Name or UPI ID'), payee.source));
  await press(payee);
  for (const key of keys) await press(key);
  await press(/^Pay ₹/);
  const slider = await screen.findByTestId('slide-to-approve');
  await act(async () => void fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } }));
}

beforeEach(async () => {
  await simulator!.reset();
  queryClient.clear();
  useNetwork.getState().setSimulateOffline(false);
  useSession.setState({ phase: 'loading', profile: null });
});

const AAROHI = [/55500 00001/, /Saffron/, /4821/] as const;

it('goes from first launch to a labelled test receipt', async () => {
  await setUp(...AAROHI);
  await pay(/Tara Kulkarni/, '250');
  await see('Paid');
  await see('Test payment. No real money moved.');
  await see('Test reference');
  await see('tara@rupezatest');
  expect((await simulator!.checkBalance('acc-saffron-4821')).available).toBe(48_000_00);
});

it('never shows success while a payment is unresolved', async () => {
  await setUp(...AAROHI);
  await pay(/Night Owl/, '180');
  await see('Checking with your bank');
  expect(screen.queryByText('Paid')).toBeNull();
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Check again' })[0]).toBeEnabled());
});

it('settles a timeout as not charged once the bank answers', async () => {
  await setUp(...AAROHI);
  await pay(/Hilltop/, '500');
  await see('Checking with your bank');
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Check again' })[0]).toBeEnabled());
  await press('Check again');
  await see('Not paid');
  await see('The bank never received it. Nothing was taken.');
});

it('explains when there is not enough money', async () => {
  await setUp(/55500 00002/, /Neem/, /2214/);
  await see('Nothing here yet');
  await pay(/Tara Kulkarni/, '41');
  await see('Not paid');
  await see(/isn’t enough money/);
});

it('asks before paying the same person the same amount twice', async () => {
  await setUp(...AAROHI);
  await pay(/Tara Kulkarni/, '9');
  await see('Paid');
  await press('Done');
  await press('Pay someone new');
  await press(/Tara Kulkarni/);
  await press('9');
  await press(/^Pay ₹9/);
  await see('Pay Tara Kulkarni again?');
});

it('refuses a tampered code and a payee outside test mode', async () => {
  await setUp(...AAROHI);
  await press('Scan and pay');
  await press('Use a test code');
  await press(/Tampered code/);
  await see('Don’t pay with this code');
  await press('Scan again');
  await press('Use a test code');
  await press(/outside the test directory/);
  await see('That’s outside test mode');
});

it('recovers when device verification fails, and from a bank with no account', async () => {
  await render(<App />);
  await press('Get started');
  await press(/55500 00004/);
  await press('Fill it in');
  await press('Verify this phone');
  await see('We couldn’t check your SIM');
  await press('Try again');
  await press(/Neem/);
  await see('No account here');
  await press('Try another bank');
  await press(/Deccan/);
  await press(/5602/);
  await press('Link account');
  await see('Recent payments');
});

it('keeps someone signed in when the app starts offline', async () => {
  await setUp(...AAROHI);
  await screen.unmount();
  queryClient.clear();
  useNetwork.getState().setSimulateOffline(true);
  await render(<App />);
  await see(/You’re offline/);
  await see('Recent payments');
});

it('says what can still be sent and when, before anything is approved', async () => {
  await setUp(...AAROHI);
  const pay = async (rupees: number, key: string) => {
    const made = await simulator!.initiatePayment({
      idempotencyKey: key,
      payeeVpa: 'noor@rupezatest',
      amount: paise(rupees * 100),
      accountId: 'acc-saffron-4821',
    });
    return simulator!.authorizePayment(made.id);
  };
  // ₹352 of the sample history is from the last day.
  await pay(40_000, 'limit-1');
  await press('Pay someone new');
  await press(/Tara Kulkarni/);
  for (const key of '60000') await press(key);
  await see(
    /^You can send up to ₹59,648 right now\. The full ₹60,000 is possible (today|tomorrow) at \d+:\d\d [ap]m\.$/,
  );
  expect(screen.getByRole('button', { name: 'Pay' })).toBeDisabled();
  await press('Delete');
  expect(screen.queryByText(/right now/)).toBeNull();
  expect(screen.getByRole('button', { name: /^Pay ₹6,000/ })).toBeEnabled();
});

it('names the limit when it is reached between making and approving a payment', async () => {
  await setUp(...AAROHI);
  jest.spyOn(simulator!, 'authorizePayment').mockRejectedValueOnce(new UpiError('DAILY_COUNT'));
  await pay(/Tara Kulkarni/, '25');
  await see('Not sent');
  await see(/most payments allowed in 24 hours\. Nothing was sent/);
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});
