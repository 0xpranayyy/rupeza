import AsyncStorage from '@react-native-async-storage/async-storage';
import { MockUpiProvider, UpiError, type AuthProvider, type UpiProvider } from '@rupeza/core';

export type AppProvider = UpiProvider & AuthProvider;

/** Synthetic records only, so plain storage is fine. Real tokens belong in the vault. */
const simulationStore = {
  get: (key: string) => AsyncStorage.getItem(key),
  set: (key: string, value: string) => AsyncStorage.setItem(key, value),
  remove: (key: string) => AsyncStorage.removeItem(key),
};

const requested = process.env.EXPO_PUBLIC_RUPEZA_PROVIDER ?? 'mock';
const latency = Number(process.env.EXPO_PUBLIC_SIMULATED_LATENCY_MS ?? 260);

/** Present only when the app is simulating. Everything test-only hangs off this being non-null. */
export const simulator: MockUpiProvider | null =
  requested === 'mock' ? new MockUpiProvider({ store: simulationStore, latency }) : null;

/**
 * There is no fallback from a live provider to the simulator: asking for one
 * that is not installed must stop the app, not quietly pretend.
 */
export const providerProblem: UpiError | null = simulator
  ? null
  : new UpiError('NOT_CONFIGURED', `Provider "${requested}" is not available in this build.`);

export function getProvider(): AppProvider {
  if (!simulator) throw providerProblem!;
  return simulator;
}
