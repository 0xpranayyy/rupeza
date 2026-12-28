export type UpiErrorCode =
  | 'OFFLINE'
  | 'NETWORK_TIMEOUT'
  | 'NOT_CONFIGURED'
  | 'INVALID_PHONE'
  | 'INVALID_CODE'
  | 'CODE_EXPIRED'
  | 'TOO_MANY_ATTEMPTS'
  | 'BINDING_FAILED'
  | 'DEVICE_NOT_BOUND'
  | 'NO_ACCOUNTS'
  | 'ACCOUNT_NOT_FOUND'
  | 'LAST_ACCOUNT'
  | 'INVALID_VPA'
  | 'VPA_NOT_FOUND'
  | 'VPA_NOT_SIMULATED'
  | 'VPA_TAKEN'
  | 'PRIMARY_VPA'
  | 'SELF_PAYMENT'
  | 'INVALID_AMOUNT'
  | 'LIMIT_EXCEEDED'
  | 'DAILY_LIMIT'
  | 'DAILY_COUNT'
  | 'BALANCE_CHECK_LIMIT'
  | 'ACCOUNT_LOOKUP_LIMIT'
  | 'DUPLICATE_SUSPECTED'
  | 'IDEMPOTENCY_CONFLICT'
  | 'ALREADY_STARTED'
  | 'PAYMENT_NOT_FOUND'
  | 'SESSION_EXPIRED'
  | 'UNKNOWN';

const RETRYABLE: ReadonlySet<UpiErrorCode> = new Set(['OFFLINE', 'NETWORK_TIMEOUT', 'BINDING_FAILED', 'UNKNOWN']);

export class UpiError extends Error {
  readonly retryable: boolean;
  constructor(
    readonly code: UpiErrorCode,
    message: string = code,
  ) {
    super(message);
    this.name = 'UpiError';
    this.retryable = RETRYABLE.has(code);
  }
}

export function toUpiError(error: unknown): UpiError {
  return error instanceof UpiError ? error : new UpiError('UNKNOWN');
}
