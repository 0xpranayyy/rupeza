import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyRequest } from 'fastify';
import { z, ZodError } from 'zod';
import { isValidVpa } from '@rupeza/core';
import { AuthService } from './auth';
import type { Db } from './db';
import { ApiError } from './errors';
import type { PspGateway } from './gateway';
import { Ledger } from './ledger';
import { DailyMatching } from './matching';
import { paymentInEvent, verifyRazorpayWebhook } from './razorpay';
import { PaymentService, SANDBOX_CHECKS, STATUS_CHECKS, type PaymentRow } from './payments';
import { verifyWebhook } from './webhook';

export interface AppOptions {
  db: Db;
  gateway: PspGateway;
  webhookSecret: string;
  /** Set only when Razorpay's sandbox stands in for the bank. */
  razorpayWebhookSecret?: string;
  mode?: 'simulation' | 'sandbox';
  now?: () => number;
  gatewayTimeout?: number;
  logger?: boolean;
  requestsPerMinute?: number;
}

const requestCode = z.strictObject({ phone: z.string().regex(/^\d{10}$/) });
const verifyCode = z.strictObject({ challengeId: z.uuid(), code: z.string().regex(/^\d{6}$/) });
const refreshBody = z.strictObject({ refreshToken: z.string().min(20).max(200) });
const createBody = z.strictObject({
  payeeVpa: z.string().max(255).refine(isValidVpa, 'must be a UPI ID'),
  amount: z.number().int().positive(),
  accountId: z.string().min(1).max(64),
  note: z.string().max(80).optional(),
  allowDuplicate: z.boolean().optional(),
});
const beginBody = z.strictObject({ attempt: z.uuid() });
const useBody = z.strictObject({ kind: z.enum(['BALANCE_CHECK', 'ACCOUNT_LOOKUP']) });
const idParam = z.object({ id: z.uuid() });
const keyHeader = z.string().regex(/^[\w-]{8,64}$/);
const listQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.uuid().optional() });
const webhookBody = z.object({ eventId: z.string().min(1).max(100), paymentId: z.uuid() });

export function buildApp(options: AppOptions) {
  const now = options.now ?? Date.now;
  const auth = new AuthService(options.db, now);
  const ledger = new Ledger(options.db, now);
  const payments = new PaymentService(
    options.db,
    options.gateway,
    now,
    options.gatewayTimeout ?? 8_000,
    ledger,
    options.mode === 'sandbox' ? SANDBOX_CHECKS : STATUS_CHECKS,
  );
  const matching = new DailyMatching(options.db, options.gateway, payments, ledger, now);

  const app = Fastify({
    bodyLimit: 16 * 1024,
    requestTimeout: 15_000,
    logger: options.logger
      ? // Paths, methods and statuses only. Bodies and headers carry phone numbers and tokens.
        {
          serializers: {
            req: (req) => ({ method: req.method, url: req.url.split('?')[0] }),
            res: (res) => ({ statusCode: res.statusCode }),
          },
        }
      : false,
  });

  app.register(rateLimit, {
    max: options.requestsPerMinute ?? 120,
    timeWindow: 60_000,
    errorResponseBuilder: () => new ApiError(429, 'RATE_LIMITED', 'Too many requests. Slow down.', true),
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ApiError)
      return reply
        .code(error.statusCode)
        .send({ error: { code: error.code, message: error.message, retryable: error.retryable } });
    if (error instanceof ZodError)
      return reply.code(400).send({
        error: {
          code: 'INVALID_REQUEST',
          message: error.issues.map((issue) => `${issue.path.join('.') || 'value'}: ${issue.message}`).join('; '),
          retryable: false,
        },
      });
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status < 500)
      return reply
        .code(status)
        .send({ error: { code: 'INVALID_REQUEST', message: 'The request could not be read.', retryable: false } });
    request.log.error({ name: (error as Error).name }, 'unhandled error');
    return reply
      .code(500)
      .send({ error: { code: 'INTERNAL', message: 'Something went wrong here.', retryable: true } });
  });
  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'No such route.', retryable: false } }),
  );

  const user = (request: FastifyRequest) => auth.authenticate(request.headers.authorization);
  const view = (row: PaymentRow) => ({
    id: row.id,
    direction: 'SENT' as const,
    counterparty: { vpa: row.payee_vpa, name: row.payee_name },
    amount: row.amount,
    accountId: row.account_id,
    note: row.note ?? undefined,
    status: row.status,
    reason: row.reason ?? undefined,
    bankReference: row.bank_reference ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    timeline: payments.events(row.id),
    simulated: true as const,
  });

  app.get('/health', async () => ({ ok: true, mode: options.mode ?? 'simulation' }));

  app.post('/v1/auth/code', { config: { rateLimit: { max: 10, timeWindow: 60_000 } } }, async (request) =>
    auth.requestCode(requestCode.parse(request.body).phone),
  );
  app.post('/v1/auth/verify', { config: { rateLimit: { max: 20, timeWindow: 60_000 } } }, async (request) => {
    const body = verifyCode.parse(request.body);
    return auth.verifyCode(body.challengeId, body.code);
  });
  app.post('/v1/auth/refresh', async (request) => auth.refresh(refreshBody.parse(request.body).refreshToken));
  app.post('/v1/auth/sign-out', async (request, reply) => {
    auth.signOut(user(request).sessionId);
    return reply.code(204).send();
  });

  app.post('/v1/payments', async (request, reply) => {
    const { id } = user(request);
    const key = keyHeader.safeParse(request.headers['idempotency-key']);
    if (!key.success)
      throw new ApiError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Send an Idempotency-Key header of 8 to 64 characters.');
    const { payment, replayed } = await payments.create(id, key.data, createBody.parse(request.body));
    return reply
      .code(replayed ? 200 : 201)
      .header('idempotent-replay', String(replayed))
      .send(view(payment));
  });
  app.post('/v1/payments/:id/authorize', async (request) =>
    view(await payments.authorize(user(request).id, idParam.parse(request.params).id)),
  );
  app.post('/v1/payments/:id/begin', async (request) =>
    view(payments.begin(user(request).id, idParam.parse(request.params).id, beginBody.parse(request.body).attempt)),
  );
  app.post('/v1/payments/:id/refresh', async (request) =>
    view(await payments.refresh(user(request).id, idParam.parse(request.params).id)),
  );
  app.get('/v1/payments/:id', async (request) =>
    view(payments.get(user(request).id, idParam.parse(request.params).id)),
  );
  app.get('/v1/payments', async (request) => {
    const { id } = user(request);
    const { limit, cursor } = listQuery.parse(request.query);
    const page = payments.list(id, limit, cursor);
    return { items: page.items.map(view), nextCursor: page.nextCursor };
  });

  app.get('/v1/limits', async (request) => payments.allowance(user(request).id));
  app.post('/v1/limits/uses', async (request, reply) => {
    payments.use(user(request).id, useBody.parse(request.body).kind);
    return reply.code(204).send();
  });

  // Signatures cover exact bytes, so this route alone reads its body as text.
  app.register(async (scope) => {
    scope.removeContentTypeParser('application/json');
    scope.addContentTypeParser('application/json', { parseAs: 'string' }, (_request, body, done) => done(null, body));
    scope.post('/v1/webhooks/psp', async (request) => {
      const raw = typeof request.body === 'string' ? request.body : '';
      const header = (name: string) =>
        typeof request.headers[name] === 'string' ? (request.headers[name] as string) : undefined;
      const trusted = verifyWebhook(
        options.webhookSecret,
        { timestamp: header('x-rupeza-timestamp'), signature: header('x-rupeza-signature') },
        raw,
        now(),
      );
      if (!trusted) throw new ApiError(401, 'BAD_SIGNATURE', 'Signature did not verify.');
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch {
        throw new ApiError(400, 'INVALID_REQUEST', 'Body is not JSON.');
      }
      const event = webhookBody.parse(json);
      return { result: await payments.handleWebhook(event.eventId, event.paymentId) };
    });

    const razorpaySecret = options.razorpayWebhookSecret;
    if (razorpaySecret)
      scope.post('/v1/webhooks/razorpay', async (request) => {
        const raw = typeof request.body === 'string' ? request.body : '';
        const { 'x-razorpay-signature': signature, 'x-razorpay-event-id': eventId } = request.headers;
        if (typeof signature !== 'string' || !verifyRazorpayWebhook(razorpaySecret, signature, raw))
          throw new ApiError(401, 'BAD_SIGNATURE', 'Signature did not verify.');
        if (typeof eventId !== 'string' || !eventId || eventId.length > 100)
          throw new ApiError(400, 'INVALID_REQUEST', 'The event has no ID.');
        let paymentId: string | null;
        try {
          paymentId = paymentInEvent(JSON.parse(raw));
        } catch {
          throw new ApiError(400, 'INVALID_REQUEST', 'Body is not JSON.');
        }
        // Accepted either way: Razorpay switches off a webhook that keeps being refused.
        return { result: paymentId ? await payments.handleWebhook(eventId, paymentId) : 'ignored' };
      });
  });

  return { app, payments, ledger, matching };
}
