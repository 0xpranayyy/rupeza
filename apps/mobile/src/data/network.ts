import NetInfo from '@react-native-community/netinfo';
import { create } from 'zustand';
import { simulator } from '@/providers';

interface Network {
  connected: boolean;
  simulateOffline: boolean;
  setSimulateOffline(value: boolean): void;
}

const apply = (connected: boolean, simulateOffline: boolean) => {
  if (simulator) simulator.offline = !connected || simulateOffline;
};

export const useNetwork = create<Network>((set, get) => ({
  connected: true,
  simulateOffline: false,
  setSimulateOffline(simulateOffline) {
    set({ simulateOffline });
    apply(get().connected, simulateOffline);
  },
}));

export function watchNetwork() {
  return NetInfo.addEventListener((state) => {
    // null means "not known yet", which is not the same as offline.
    const connected = state.isConnected !== false;
    useNetwork.setState({ connected });
    apply(connected, useNetwork.getState().simulateOffline);
  });
}

export const useIsOffline = () => useNetwork((state) => !state.connected || state.simulateOffline);
