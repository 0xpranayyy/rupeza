import { paise, type Payment } from '@rupeza/core';
import { receiptText } from '@/data/copy';
import { pastTo, secondLook, usualAmounts } from '@/data/habits';
import { addressIn } from '@/features/pay/UpiId';

const sent = (rupees: number, over: Partial<Payment> = {}): Payment =>
  ({
    id: `p${rupees}`,
    amount: paise(rupees * 100),
    direction: 'SENT',
    status: 'SUCCESS',
    counterparty: { vpa: 'tara@rupezatest', name: 'Tara Kulkarni', isMerchant: false },
    createdAt: 0,
    updatedAt: 0,
    timeline: [],
    ...over,
  }) as unknown as Payment;

it('learns only from payments that reached this exact address', () => {
  const other = sent(5, { counterparty: { vpa: 'tara@rupezatest2', name: 'T', isMerchant: false } });
  const past = pastTo('tara@rupezatest', [
    sent(40),
    other,
    sent(90, { status: 'FAILED' }),
    sent(70, { direction: 'RECEIVED' }),
    sent(40),
    sent(250),
  ]);
  expect(usualAmounts(past)).toEqual([4000, 25000]);
});

it('asks for a second look only when something is out of the ordinary', () => {
  expect(secondLook(paise(3000), [])).toMatch(/first payment/);
  expect(secondLook(paise(50_000), [sent(400)])).toBeNull();
  expect(secondLook(paise(90_000), [sent(40)])).toBeNull();
  expect(secondLook(paise(400_000), [sent(400)])).toMatch(/₹400.*extra zero/);
});

it('finds a UPI ID however it was copied', () => {
  expect(addressIn(' Tara@RupezaTest ')).toBe('tara@rupezatest');
  expect(addressIn('Send it to tara@rupezatest, thanks')).toBe('tara@rupezatest');
  expect(addressIn('upi://pay?pa=tara%40rupezatest&pn=Tara&cu=INR')).toBe('tara@rupezatest');
  expect(addressIn('call me at five')).toBeNull();
});

it('opens every shared receipt with the test notice', () => {
  expect(receiptText(sent(30)).split('\n')[0]).toBe('TEST PAYMENT. No real money moved.');
});
