import { UpiError, type Payment } from '@rupeza/core';
import { JuspayUpiProvider, type TpapBridge } from '@/providers/juspay/JuspayUpiProvider';
import type * as Providers from '@/providers';
import type { PaymentsApi } from '@/providers/juspay/PaymentsApi';

const payment = (status: string) => ({ id: 'p1', status }) as Payment;

describe('live adapter boundary', () => {
  const setup = (overrides: object, collect: () => Promise<void> = async () => undefined) => {
    const api = {
      get: jest.fn(async () => payment('CREATED')),
      begin: jest.fn(async () => payment('AWAITING_PIN')),
      refresh: jest.fn(async () => payment('PENDING')),
      ...overrides,
    };
    const collectAuthorization = jest.fn(collect);
    const provider = new JuspayUpiProvider(
      { collectAuthorization } as unknown as TpapBridge,
      api as unknown as PaymentsApi,
      () => 'attempt-1',
    );
    return { api, collectAuthorization, provider };
  };
  it.each([
    ['finishes', async () => undefined],
    ['crashes', async () => Promise.reject(new Error('dismissed'))],
  ])('reports what the backend says when the PIN screen %s', async (_name, collect) => {
    const { api, provider } = setup({}, collect);
    expect((await provider.authorizePayment('p1')).status).toBe('PENDING');
    expect(api.refresh).toHaveBeenCalledTimes(1);
  });
  it('keeps the PIN screen shut unless the backend has recorded the start', async () => {
    const { collectAuthorization, provider } = setup({
      begin: async () => Promise.reject(new UpiError('OFFLINE')),
    });
    await expect(provider.authorizePayment('p1')).rejects.toMatchObject({ code: 'OFFLINE' });
    expect(collectAuthorization).not.toHaveBeenCalled();
  });
  it('says pending, never not sent, when the network dies after the PIN', async () => {
    const { provider } = setup({ refresh: async () => Promise.reject(new UpiError('OFFLINE')) });
    expect((await provider.authorizePayment('p1')).status).toBe('PENDING');
  });
  it('opens the PIN screen once, however often approval is tapped', async () => {
    const { collectAuthorization, provider } = setup({ get: async () => payment('AWAITING_PIN') });
    await Promise.all([provider.authorizePayment('p1'), provider.authorizePayment('p1')]);
    await provider.authorizePayment('p1');
    expect(collectAuthorization).toHaveBeenCalledTimes(1);
  });
  it.each(['PENDING', 'SUCCESS'])('does not open it for a payment that is already %s', async (status) => {
    const { collectAuthorization, provider } = setup({ get: async () => payment(status) });
    expect((await provider.authorizePayment('p1')).status).toBe(status);
    expect(collectAuthorization).not.toHaveBeenCalled();
  });
  it('asks for the outcome when another phone started the payment', async () => {
    const { api, collectAuthorization, provider } = setup({
      begin: async () => Promise.reject(new UpiError('ALREADY_STARTED')),
    });
    expect((await provider.authorizePayment('p1')).status).toBe('PENDING');
    expect(api.refresh).toHaveBeenCalled();
    expect(collectAuthorization).not.toHaveBeenCalled();
  });
});

it.each([
  ['checkBalance', 'BALANCE_CHECK'],
  ['discoverAccounts', 'ACCOUNT_LOOKUP'],
] as const)('%s asks the backend first, and never reaches the bank when refused', async (method, kind) => {
  const sdk = { checkBalance: jest.fn(), discoverAccounts: jest.fn() };
  const use = jest.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new UpiError('BALANCE_CHECK_LIMIT'));
  const provider = new JuspayUpiProvider(sdk as unknown as TpapBridge, { use } as unknown as PaymentsApi, () => 'a');
  await provider[method]('x');
  await expect(provider[method]('x')).rejects.toMatchObject({ code: 'BALANCE_CHECK_LIMIT' });
  expect(use).toHaveBeenCalledWith(kind);
  expect(sdk[method]).toHaveBeenCalledTimes(1);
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
