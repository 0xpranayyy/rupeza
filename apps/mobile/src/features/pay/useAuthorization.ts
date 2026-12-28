import { isSettled, toUpiError, type Payment, type UpiError, type UpiErrorCode } from '@rupeza/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { feedback } from '@/data/feedback';
import { haptic } from '@/data/haptics';
import { refreshPayments } from '@/data/queries';
import { getProvider } from '@/providers';

const AUTO_CHECKS = 2;
const LATENCY = Number(process.env.EXPO_PUBLIC_SIMULATED_LATENCY_MS ?? 260);
const CHECK_DELAY = LATENCY * 5;
/** Long enough to see the seal turn. A result that flashes past is harder to trust than one that lands. */
const SETTING_OFF = Math.min(LATENCY * 4, 1100);

const LIMITS: ReadonlySet<UpiErrorCode> = new Set(['DAILY_LIMIT', 'DAILY_COUNT']);

export type Progress =
  | { stage: 'sending' }
  | { stage: 'known'; payment: Payment; checking: boolean; checkFailed: boolean }
  /** Approval never left the phone, so nothing can have been taken. */
  | { stage: 'unsent'; /** Set when a daily limit stopped it, so trying again at once can't help. */ limit?: UpiError };

/**
 * Sends an approved payment and reports what the provider says about it. A
 * dropped or late reply is treated as "unknown": the status is asked for again,
 * never assumed to be a success or a failure.
 */
export function useAuthorization(paymentId: string) {
  const [progress, setProgress] = useState<Progress>({ stage: 'sending' });
  const alive = useRef(true);
  const started = useRef(false);

  const settle = useCallback((payment: Payment, checking: boolean, checkFailed = false) => {
    if (!alive.current) return;
    setProgress({ stage: 'known', payment, checking, checkFailed });
    if (!checking && !checkFailed) feedback.result(payment.status);
  }, []);

  const send = useCallback(async () => {
    const provider = getProvider();
    setProgress({ stage: 'sending' });
    let payment: Payment;
    const underway = new Promise((resolve) => setTimeout(resolve, SETTING_OFF));
    try {
      payment = await provider.authorizePayment(paymentId);
    } catch (error) {
      const code = toUpiError(error).code;
      const latest = await provider.getTransaction(paymentId).catch(() => null);
      if (!latest || (latest.status === 'CREATED' && code !== 'NETWORK_TIMEOUT')) {
        if (alive.current) setProgress({ stage: 'unsent', limit: LIMITS.has(code) ? toUpiError(error) : undefined });
        haptic.warning();
        refreshPayments();
        return;
      }
      payment = latest;
    }
    refreshPayments();
    await underway;
    for (let tries = 0; tries < AUTO_CHECKS && !isSettled(payment.status) && alive.current; tries++) {
      settle(payment, true);
      await new Promise((resolve) => setTimeout(resolve, CHECK_DELAY));
      payment = await provider.refreshPayment(paymentId).catch(() => payment);
    }
    settle(payment, false);
    refreshPayments();
  }, [paymentId, settle]);

  const check = useCallback(
    async (current: Payment) => {
      setProgress({ stage: 'known', payment: current, checking: true, checkFailed: false });
      try {
        settle(await getProvider().refreshPayment(paymentId), false);
      } catch {
        settle(current, false, true);
      }
      refreshPayments();
    },
    [paymentId, settle],
  );

  useEffect(() => {
    alive.current = true;
    if (!started.current) {
      started.current = true;
      void send();
    }
    return () => {
      alive.current = false;
    };
  }, [send]);

  return { progress, send, check };
}
