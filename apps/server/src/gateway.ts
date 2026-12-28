import {
  findTestPayee,
  paise,
  scenarioStep,
  SCENARIOS,
  type FailureReason,
  type Paise,
  type PaymentStatus,
} from '@rupeza/core';

export interface GatewayReply {
  status: Extract<PaymentStatus, 'PENDING' | 'SUCCESS' | 'FAILED' | 'DECLINED' | 'REVERSED'>;
  reason?: FailureReason;
  bankReference?: string;
}

export interface GatewayPayment {
  id: string;
  payeeVpa: string;
  amount: Paise;
}

/** One line of the bank's own account of a day: money that left, or came back. */
export interface BankRecord {
  paymentId: string;
  kind: 'PAID' | 'RETURNED';
  amount: Paise;
  reference: string;
  at: number;
}

/**
 * The one seam between Rupeza and whoever moves the money. A licensed
 * implementation holds its signing keys behind this interface, on the server.
 */
export interface PspGateway {
  submit(payment: GatewayPayment, signal: AbortSignal): Promise<GatewayReply>;
  status(paymentId: string, signal: AbortSignal): Promise<GatewayReply>;
  resolvePayee(vpa: string): Promise<{ name: string } | null>;
  /** Everything the bank moved between two moments. It must fail rather than return part of the list. */
  records(from: number, to: number, signal: AbortSignal): Promise<readonly BankRecord[]>;
}

const reference = (id: string) => `SIM-${id.slice(0, 8).toUpperCase()}`;
const SIMULATED_FUNDS = paise(50_000_00);

/** Answers from the shared scenario table. Submitting the same payment twice returns the first answer. */
export class SimulatedGateway implements PspGateway {
  private readonly seen = new Map<string, { payment: GatewayPayment; replies: number; short: boolean; at: number }>();
  submissions = 0;

  constructor(private readonly now: () => number = Date.now) {}

  async submit(payment: GatewayPayment, signal: AbortSignal): Promise<GatewayReply> {
    const known = this.seen.get(payment.id);
    if (known) return this.reply(payment.id, known, false);
    this.submissions++;
    const entry = { payment, replies: 0, short: payment.amount > SIMULATED_FUNDS, at: this.now() };
    this.seen.set(payment.id, entry);
    if (!entry.short && SCENARIOS[this.scenario(payment)].throwsTimeout) {
      entry.replies++;
      // Accept the payment, then never answer: the caller's own deadline has to end the wait.
      await new Promise<never>((_, reject) => {
        const abort = () => reject(new Error('aborted'));
        if (signal.aborted) abort();
        else signal.addEventListener('abort', abort, { once: true });
      });
    }
    return this.reply(payment.id, entry, true);
  }

  async status(paymentId: string): Promise<GatewayReply> {
    const entry = this.seen.get(paymentId);
    // The process restarted, or submission never arrived. "Unknown" is pending, never failed.
    if (!entry) return { status: 'PENDING' };
    return this.reply(paymentId, entry, true);
  }

  async resolvePayee(vpa: string) {
    const payee = findTestPayee(vpa);
    return payee ? { name: payee.name } : null;
  }

  /** How each payment truly ended, which is what a bank's file would show whether or not anyone asked. */
  async records(from: number, to: number): Promise<readonly BankRecord[]> {
    return [...this.seen.values()].flatMap(({ payment, short, at }) => {
      const end = short ? undefined : SCENARIOS[this.scenario(payment)].steps.at(-1)?.status;
      if (at < from || at >= to || (end !== 'SUCCESS' && end !== 'REVERSED')) return [];
      const line = { paymentId: payment.id, amount: payment.amount, reference: reference(payment.id), at };
      const paid: BankRecord = { ...line, kind: 'PAID' };
      return end === 'SUCCESS' ? [paid] : [paid, { ...line, kind: 'RETURNED' }];
    });
  }

  private scenario(payment: GatewayPayment) {
    return findTestPayee(payment.payeeVpa)?.scenario ?? 'FAILED';
  }

  private reply(
    id: string,
    entry: { payment: GatewayPayment; replies: number; short: boolean },
    advance: boolean,
  ): GatewayReply {
    if (entry.short) return { status: 'FAILED', reason: 'INSUFFICIENT_FUNDS' };
    const step = scenarioStep(this.scenario(entry.payment), advance ? entry.replies++ : Math.max(0, entry.replies - 1));
    return {
      status: step.status as GatewayReply['status'],
      reason: step.reason,
      bankReference: reference(id),
    };
  }
}
