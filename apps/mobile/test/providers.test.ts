import { UpiError, type Payment } from '@rupeza/core';
import { JuspayUpiProvider, type TpapBridge } from '@/providers/juspay/JuspayUpiProvider';
import type * as Providers from '@/providers';
import type { PaymentsApi } from '@/providers/juspay/PaymentsApi';

const payment = (status: string) => ({ id: 'p1', status }) as Payment;

describe('live adapter boundary', () => {
  it('reports what the backend says, whatever the SDK did', async () => {
    const api = {
      get: async () => payment('CREATED'),
      refresh: jest.fn(async () => payment('PENDING')),
    } as unknown as PaymentsApi;
    const crashed = {
      collectAuthorization: async () => Promise.reject(new Error('dismissed')),
    } as unknown as TpapBridge;
    const finished = { collectAuthorization: async () => undefined } as unknown as TpapBridge;
    expect((await new JuspayUpiProvider(crashed, api).authorizePayment('p1')).status).toBe('PENDING');
    expect((await new JuspayUpiProvider(finished, api).authorizePayment('p1')).status).toBe('PENDING');
    expect(api.refresh).toHaveBeenCalledTimes(2);
  });
  it('never opens the PIN screen again for a payment already on its way', async () => {
    const collectAuthorization = jest.fn();
    const api = { get: async () => payment('PENDING') } as unknown as PaymentsApi;
    const provider = new JuspayUpiProvider({ collectAuthorization } as unknown as TpapBridge, api);
    expect((await provider.authorizePayment('p1')).status).toBe('PENDING');
    expect(collectAuthorization).not.toHaveBeenCalled();
  });
});

describe('provider selection', () => {
  const load = (value: string | undefined) => {
    let loaded!: typeof Providers;
    const before = process.env.EXPO_PUBLIC_RUPEZA_PROVIDER;
    if (value === undefined) delete process.env.EXPO_PUBLIC_RUPEZA_PROVIDER;
    else process.env.EXPO_PUBLIC_RUPEZA_PROVIDER = value;
    jest.isolateModules(() => {
      loaded = jest.requireActual('@/providers');
    });
    if (before === undefined) delete process.env.EXPO_PUBLIC_RUPEZA_PROVIDER;
    else process.env.EXPO_PUBLIC_RUPEZA_PROVIDER = before;
    return loaded;
  };
  it('simulates by default', () => expect(load(undefined).getProvider().mode).toBe('simulation'));
  it('stops instead of simulating when a live provider is asked for', () => {
    const live = load('juspay');
    expect(live.simulator).toBeNull();
    expect(() => live.getProvider()).toThrow(/not available/);
  });
});

it('marks only transient errors as retryable', () => {
  expect(new UpiError('NETWORK_TIMEOUT').retryable).toBe(true);
  expect(new UpiError('LIMIT_EXCEEDED').retryable).toBe(false);
});
