import { buildApp } from './app';
import { loadConfig } from './config';
import { openDb } from './db';
import { SimulatedGateway } from './gateway';

const RECONCILE_EVERY = 15_000;

const config = loadConfig(process.env);
const db = openDb(config.DATABASE_PATH);
const { app, payments } = buildApp({
  db,
  gateway: new SimulatedGateway(),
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
