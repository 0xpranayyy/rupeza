import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { vault } from './vault';

export type Appearance = 'system' | 'light' | 'dark';

interface Preferences {
  appearance: Appearance;
  /** Kept in the vault, so clearing it takes the same access as reading a secret. */
  appLock: boolean;
  load(): Promise<void>;
  setAppearance(value: Appearance): void;
  setAppLock(value: boolean): Promise<void>;
}

const APPEARANCE = 'rupeza.appearance';
const APP_LOCK = 'rupeza.app-lock';

export const usePreferences = create<Preferences>((set) => ({
  appearance: 'system',
  appLock: false,
  async load() {
    const [appearance, appLock] = await Promise.all([
      AsyncStorage.getItem(APPEARANCE).catch(() => null),
      vault.get(APP_LOCK).catch(() => null),
    ]);
    set({
      appearance: appearance === 'light' || appearance === 'dark' ? appearance : 'system',
      appLock: appLock === 'on',
    });
  },
  setAppearance(appearance) {
    set({ appearance });
    void AsyncStorage.setItem(APPEARANCE, appearance).catch(() => undefined);
  },
  async setAppLock(appLock) {
    if (appLock) await vault.set(APP_LOCK, 'on');
    else await vault.remove(APP_LOCK);
    set({ appLock });
  },
}));
