import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const tsx = createRequire(import.meta.url).resolve('tsx/cli');
const main = fileURLToPath(new URL('../src/main.ts', import.meta.url));

const run = (env: Record<string, string>) =>
  new Promise<{ output: string; listening: boolean }>((resolve) => {
    const child = spawn(process.execPath, [tsx, main], {
      env: { PATH: process.env.PATH, PORT: '18787', HOST: '127.0.0.1', DATABASE_PATH: ':memory:', ...env },
    });
    let output = '';
    const read = (chunk: Buffer) => {
      output += chunk;
      if (output.includes('Server listening')) child.kill('SIGTERM');
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', () => resolve({ output, listening: output.includes('Server listening') }));
  });

it('starts as a real process, and refuses to start without a secret or in live mode', async () => {
  const secret = 'x'.repeat(32);
  const [good, noSecret, live] = await Promise.all([
    run({ WEBHOOK_SECRET: secret }),
    run({}),
    run({ WEBHOOK_SECRET: secret, RUPEZA_MODE: 'live' }),
  ]);
  expect(good.listening).toBe(true);
  expect(good.output).not.toContain(secret);
  expect([noSecret.listening, live.listening]).toEqual([false, false]);
}, 20_000);
