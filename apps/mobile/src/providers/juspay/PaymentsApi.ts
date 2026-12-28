import {
  UpiError,
  type Allowance,
  type LimitedUse,
  type Payment,
  type PaymentRequest,
  type TransactionPage,
  type UpiErrorCode,
} from '@rupeza/core';

export interface TokenVault {
  read(): Promise<{ accessToken: string; refreshToken: string } | null>;
  write(tokens: { accessToken: string; refreshToken: string }): Promise<void>;
  clear(): Promise<void>;
}

type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal: AbortSignal },
) => Promise<{ status: number; json(): Promise<unknown> }>;

const KNOWN: ReadonlySet<string> = new Set<UpiErrorCode>([
  'INVALID_VPA',
  'VPA_NOT_FOUND',
  'INVALID_AMOUNT',
  'LIMIT_EXCEEDED',
  'DAILY_LIMIT',
  'DAILY_COUNT',
  'BALANCE_CHECK_LIMIT',
  'ACCOUNT_LOOKUP_LIMIT',
  'DUPLICATE_SUSPECTED',
  'IDEMPOTENCY_CONFLICT',
  'ALREADY_STARTED',
  'PAYMENT_NOT_FOUND',
  'SESSION_EXPIRED',
]);

/** Talks to Rupeza's own backend, which owns the ledger and every signing key. */
export class PaymentsApi {
  private refreshing: Promise<void> | null = null;

  constructor(
    private readonly baseUrl: string,
    private readonly vault: TokenVault,
    private readonly fetcher: Fetch = fetch as unknown as Fetch,
    private readonly timeout = 12_000,
  ) {}

  create(request: PaymentRequest): Promise<Payment> {
    const { idempotencyKey, ...body } = request;
    return this.send('POST', '/v1/payments', body, { 'idempotency-key': idempotencyKey });
  }
  authorize(id: string): Promise<Payment> {
    return this.send('POST', `/v1/payments/${encodeURIComponent(id)}/authorize`);
  }
  begin(id: string, attempt: string): Promise<Payment> {
    return this.send('POST', `/v1/payments/${encodeURIComponent(id)}/begin`, { attempt });
  }
  refresh(id: string): Promise<Payment> {
    return this.send('POST', `/v1/payments/${encodeURIComponent(id)}/refresh`);
  }
  get(id: string): Promise<Payment> {
    return this.send('GET', `/v1/payments/${encodeURIComponent(id)}`);
  }
  allowance(): Promise<Allowance> {
    return this.send('GET', '/v1/limits');
  }
  use(kind: LimitedUse): Promise<void> {
    return this.send('POST', '/v1/limits/uses', { kind });
  }
  list(limit = 20, cursor?: string): Promise<TransactionPage> {
    return this.send('GET', `/v1/payments?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
  }

  private async send<T>(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
    retried = false,
  ): Promise<T> {
    const tokens = await this.vault.read();
    if (!tokens) throw new UpiError('SESSION_EXPIRED');
    const response = await this.request(method, path, body, {
      ...headers,
      authorization: `Bearer ${tokens.accessToken}`,
    });
    if (response.status === 401 && !retried) {
      await this.renew(tokens.accessToken);
      return this.send(method, path, body, headers, true);
    }
    if (response.status === 204) return undefined as T;
    const json = (await response.json()) as T & { error?: { code?: string; message?: string } };
    if (response.status >= 400) {
      const code = json.error?.code ?? '';
      throw new UpiError(KNOWN.has(code) ? (code as UpiErrorCode) : 'UNKNOWN', json.error?.message);
    }
    return json;
  }

  /** Refresh tokens work once, so parallel requests must share a single renewal. */
  private renew(rejectedAccessToken: string): Promise<void> {
    this.refreshing ??= (async () => {
      try {
        const current = await this.vault.read();
        if (!current) throw new UpiError('SESSION_EXPIRED');
        // Another request finished renewing while this one was in flight: spending the old token again
        // would look like theft to the server and end the session.
        if (current.accessToken !== rejectedAccessToken) return;
        const response = await this.request('POST', '/v1/auth/refresh', { refreshToken: current.refreshToken }, {});
        if (response.status === 401) {
          await this.vault.clear();
          throw new UpiError('SESSION_EXPIRED');
        }
        if (response.status !== 200) throw new UpiError('UNKNOWN');
        await this.vault.write((await response.json()) as { accessToken: string; refreshToken: string });
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  private async request(method: string, path: string, body: unknown, headers: Record<string, string>) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);
    try {
      return await this.fetcher(`${this.baseUrl}${path}`, {
        method,
        headers: { ...headers, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      throw new UpiError(controller.signal.aborted ? 'NETWORK_TIMEOUT' : 'OFFLINE');
    } finally {
      clearTimeout(timer);
    }
  }
}
