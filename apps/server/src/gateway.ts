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

/**
 * The one seam between Rupeza and whoever moves the money. A licensed
 * implementation holds its signing keys behind this interface, on the server.
 */
export interface PspGateway {
  submit(payment: GatewayPayment, signal: AbortSignal): Promise<GatewayReply>;
  status(paymentId: string, signal: AbortSignal): Promise<GatewayReply>;
  resolvePayee(vpa: string): Promise<{ name: string } | null>;
}

const SIMULATED_FUNDS = paise(50_000_00);

/** Answers from the shared scenario table. Submitting the same payment twice returns the first answer. */
export class SimulatedGateway implements PspGateway {
  private readonly seen = new Map<string, { payment: GatewayPayment; replies: number; short: boolean }>();
  submissions = 0;

  async submit(payment: GatewayPayment, signal: AbortSignal): Promise<GatewayReply> {
    const known = this.seen.get(payment.id);
    if (known) return this.reply(payment.id, known, false);
    this.submissions++;
    const entry = { payment, replies: 0, short: payment.amount > SIMULATED_FUNDS };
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
      bankReference: `SIM-${id.slice(0, 8).toUpperCase()}`,
    };
  }
}
