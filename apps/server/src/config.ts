import { z } from 'zod';

const secret = z.string().min(32, 'must be at least 32 characters');
const base = z.object({
  PORT: z.coerce.number().int().positive().default(8787),
  HOST: z.string().default('127.0.0.1'),
  DATABASE_PATH: z.string().default(':memory:'),
  WEBHOOK_SECRET: secret,
});
const sandbox = z.object({
  // Razorpay's test and live modes share one address. Only the key tells them apart.
  RAZORPAY_KEY_ID: z.string().regex(/^rzp_test_\w+$/, 'must be a test key, which starts with rzp_test_'),
  RAZORPAY_KEY_SECRET: z.string().min(1),
  RAZORPAY_ACCOUNT_NUMBER: z.string().regex(/^\w+$/),
  // Left empty when Razorpay has no public address to send events to.
  RAZORPAY_WEBHOOK_SECRET: z.union([z.literal('').transform(() => undefined), secret]).optional(),
});

export function loadConfig(env: Record<string, string | undefined>) {
  const config = base.parse(env);
  const mode = env.RUPEZA_MODE || 'simulation';
  if (mode === 'simulation') return { ...config, RUPEZA_MODE: 'simulation' as const, razorpay: undefined };
  if (mode === 'sandbox') {
    const keys = sandbox.parse(env);
    return {
      ...config,
      RUPEZA_MODE: 'sandbox' as const,
      razorpay: {
        keyId: keys.RAZORPAY_KEY_ID,
        keySecret: keys.RAZORPAY_KEY_SECRET,
        accountNumber: keys.RAZORPAY_ACCOUNT_NUMBER,
        webhookSecret: keys.RAZORPAY_WEBHOOK_SECRET,
      },
    };
  }
  throw new Error(
    `RUPEZA_MODE=${mode} is refused. This build has no licensed payment gateway: it needs Juspay credentials, PSP bank onboarding and NPCI approval first.`,
  );
}
