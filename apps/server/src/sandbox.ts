/* eslint-disable no-console -- a command someone runs by hand, so printing is its job */
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { formatPaise, paise, TEST_CODE } from '@rupeza/core';
import { buildApp } from './app';
import { loadConfig } from './config';
import { openDb } from './db';
import { RazorpaySandboxGateway } from './razorpay';

/**
 * Sends one test payment through the whole server and Razorpay's sandbox, then follows it while you move it
 * on Razorpay's dashboard. Run it with: npm run sandbox -- 30
 */
const rupees = Number(process.argv[2] ?? '30');
if (!Number.isInteger(rupees) || rupees < 1) throw new Error('Give an amount in whole rupees, such as 30.');
const PAYEE = 'meghdoot.chai@rupezatest';

const { razorpay } = loadConfig({
  WEBHOOK_SECRET: randomBytes(32).toString('hex'),
  ...process.env,
  RUPEZA_MODE: 'sandbox',
});
const gateway = new RazorpaySandboxGateway(razorpay!);
// Proves the keys and the account number before anything is sent.
await gateway.status(randomUUID(), AbortSignal.timeout(10_000)).catch((error: Error) => {
  console.error(`Nothing was sent. ${error.message}`);
  console.error('Check the test keys and account number in apps/server/.env. Steps: docs/razorpay.md');
  process.exit(1);
});
console.log('Razorpay accepted the test keys.');

const { app, payments, ledger } = buildApp({
  db: openDb(':memory:'),
  gateway,
  webhookSecret: randomBytes(32).toString('hex'),
  gatewayTimeout: 12_000,
  mode: 'sandbox',
});
const post = async (url: string, payload?: object, headers: Record<string, string> = {}) => {
  const response = await app.inject({ method: 'POST', url, payload, headers });
  if (response.statusCode >= 400) throw new Error(`${url}: ${response.body}`);
  return response.json();
};
const { challengeId } = await post('/v1/auth/code', { phone: '5550000001' });
const { accessToken } = await post('/v1/auth/verify', { challengeId, code: TEST_CODE });
const authorization = `Bearer ${accessToken}`;
const { id } = await post(
  '/v1/payments',
  { payeeVpa: PAYEE, amount: rupees * 100, accountId: 'acc-saffron-4821' },
  { authorization, 'idempotency-key': randomUUID() },
);
let { status } = await post(`/v1/payments/${id}/authorize`, undefined, { authorization });
console.log(`${formatPaise(paise(rupees * 100))} to ${PAYEE}: ${status}. Reference ${id}`);

if (status === 'PENDING')
  console.log('Open the payout in RazorpayX test mode and move it to processed or reversed. Waiting up to 30 minutes.');
for (const end = Date.now() + 30 * 60_000; status === 'PENDING' && Date.now() < end;) {
  await wait(5_000);
  // What a webhook does when the server has a public address: it makes us ask Razorpay.
  await payments.handleWebhook(randomUUID(), id).catch(() => console.log('Razorpay did not answer. Trying again.'));
  status = payments.find(id)!.status;
}
console.log(`Ended as ${status}. The ledger says ${formatPaise(paise(ledger.taken(id)))} left the account.`);
await app.close();
