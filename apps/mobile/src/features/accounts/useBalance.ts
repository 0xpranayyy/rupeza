import type { Balance } from '@rupeza/core';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { getProvider } from '@/providers';

const VISIBLE_FOR = 30_000;

/** A balance is asked for, shown briefly and forgotten. It is never cached or saved. */
export function useBalance(accountId: string | undefined) {
  const [balance, setBalance] = useState<Balance | null>(null);
  const [asking, setAsking] = useState(false);
  const check = useMutation({
    mutationFn: (id: string) => getProvider().checkBalance(id),
    gcTime: 0,
    onSuccess: setBalance,
    onSettled: () => setAsking(false),
  });

  useEffect(() => {
    if (!balance) return;
    const timer = setTimeout(() => setBalance(null), VISIBLE_FOR);
    return () => clearTimeout(timer);
  }, [balance]);

  return {
    balance: balance?.accountId === accountId ? balance : null,
    asking,
    busy: check.isPending,
    error: check.error,
    ask: () => {
      check.reset();
      setAsking(true);
    },
    cancel: () => setAsking(false),
    approve: () => accountId && check.mutate(accountId),
    hide: () => setBalance(null),
  };
}
