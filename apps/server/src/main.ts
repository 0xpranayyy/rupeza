import { buildApp } from './app';
import { loadConfig } from './config';
import { openDb } from './db';
import { SimulatedGateway } from './gateway';
import { RazorpaySandboxGateway } from './razorpay';

const RECONCILE_EVERY = 15_000;
/** A sandbox payment takes three requests to Razorpay. */
const SANDBOX_TIMEOUT = 12_000;

const config = loadConfig(process.env);
const db = openDb(config.DATABASE_PATH);
const { app, payments, matching } = buildApp({
  db,
  gateway: config.razorpay ? new RazorpaySandboxGateway(config.razorpay) : new SimulatedGateway(),
  gatewayTimeout: config.razorpay ? SANDBOX_TIMEOUT : undefined,
  mode: config.RUPEZA_MODE,
  razorpayWebhookSecret: config.razorpay?.webhookSecret,
  webhookSecret: config.WEBHOOK_SECRET,
  logger: true,
});

let running = false;
const timer = setInterval(async () => {
  if (running) return;
  running = true;
  try {
    const result = await payments.reconcile();
    if (result.checked || result.expired) app.log.info(result, 'reconciled');
    for (const run of await matching.catchUp()) {
      // Errors are what the alerting watches. Kinds and counts only: no names, UPI IDs or amounts.
      if (run.result === 'matched') app.log.info(run, 'day matched with the bank');
      else app.log.error(run, run.result === 'failed' ? 'bank records unavailable' : 'differences with the bank');
    }
  } catch (error) {
    app.log.error({ name: (error as Error).name }, 'reconcile failed');
  } finally {
    running = false;
  }
}, RECONCILE_EVERY);

async function stop() {
  clearInterval(timer);
  await app.close();
  db.close();
  process.exit(0);
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);

await app.listen({ port: config.PORT, host: config.HOST });
