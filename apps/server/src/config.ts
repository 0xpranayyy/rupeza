import { z } from 'zod';

const schema = z.object({
  RUPEZA_MODE: z.string().default('simulation'),
  PORT: z.coerce.number().int().positive().default(8787),
  HOST: z.string().default('127.0.0.1'),
  DATABASE_PATH: z.string().default(':memory:'),
  WEBHOOK_SECRET: z.string().min(32, 'must be at least 32 characters'),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: Record<string, string | undefined>): Config {
  const config = schema.parse(env);
  if (config.RUPEZA_MODE !== 'simulation') {
    throw new Error(
      `RUPEZA_MODE=${config.RUPEZA_MODE} is refused. This build has no licensed payment gateway: it needs Juspay credentials, PSP bank onboarding and NPCI approval first.`,
    );
  }
  return config;
}
