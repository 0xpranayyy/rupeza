import { toUpiError, type TransactionQuery } from '@rupeza/core';
import { QueryClient, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getProvider } from '@/providers';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // The provider decides what works offline, not the query library.
      networkMode: 'always',
      retry: (count, error) => count < 1 && toUpiError(error).code === 'NETWORK_TIMEOUT',
      refetchOnWindowFocus: false,
    },
    mutations: { networkMode: 'always', retry: false },
  },
});

export const useAccounts = () => useQuery({ queryKey: ['accounts'], queryFn: () => getProvider().listAccounts() });
export const useVpas = () => useQuery({ queryKey: ['vpas'], queryFn: () => getProvider().listVpas() });
export const useBanks = () => useQuery({ queryKey: ['banks'], queryFn: () => getProvider().listBanks() });
export const usePayees = () => useQuery({ queryKey: ['payees'], queryFn: () => getProvider().listFrequentPayees() });

export const usePayment = (id: string) =>
  useQuery({ queryKey: ['payment', id], queryFn: () => getProvider().getTransaction(id), staleTime: 0 });

export const useTransactions = (query: Omit<TransactionQuery, 'cursor'>) =>
  useInfiniteQuery({
    queryKey: ['transactions', query],
    queryFn: ({ pageParam }) => getProvider().listTransactions({ ...query, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
  });

/** What can still be sent. Asked again each time, because another phone may have paid. */
export const useAllowance = () =>
  useQuery({ queryKey: ['allowance'], queryFn: () => getProvider().getAllowance(), staleTime: 0 });

export function refreshPayments() {
  void queryClient.invalidateQueries({ queryKey: ['allowance'] });
  void queryClient.invalidateQueries({ queryKey: ['transactions'] });
  void queryClient.invalidateQueries({ queryKey: ['payment'] });
}
export const refreshAccounts = () => queryClient.invalidateQueries({ queryKey: ['accounts'] });
export const refreshVpas = () => queryClient.invalidateQueries({ queryKey: ['vpas'] });
