import { createHmac, timingSafeEqual } from 'node:crypto';

const TOLERANCE = 5 * 60_000;

export function signWebhook(secret: string, timestamp: number, body: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

/**
 * Verifies the simulator's own webhook envelope. Juspay's real signature
 * scheme must come from their onboarding documents and gets its own verifier.
 */
export function verifyWebhook(
  secret: string,
  headers: { timestamp?: string; signature?: string },
  body: string,
  now: number,
): boolean {
  const timestamp = Number(headers.timestamp);
  if (!headers.signature || !Number.isSafeInteger(timestamp) || Math.abs(now - timestamp) > TOLERANCE) return false;
  const expected = Buffer.from(signWebhook(secret, timestamp, body));
  const actual = Buffer.from(headers.signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
