import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { vault } from './vault';

export type Appearance = 'system' | 'light' | 'dark';

interface Preferences {
  appearance: Appearance;
  /** Kept in the vault, so clearing it takes the same access as reading a secret. */
  appLock: boolean;
  sounds: boolean;
  vibration: boolean;
  load(): Promise<void>;
  setSounds(value: boolean): void;
  setVibration(value: boolean): void;
  setAppearance(value: Appearance): void;
  setAppLock(value: boolean): Promise<void>;
}

const APPEARANCE = 'rupeza.appearance';
const SOUNDS = 'rupeza.sounds';
const VIBRATION = 'rupeza.vibration';
const APP_LOCK = 'rupeza.app-lock';

export const usePreferences = create<Preferences>((set) => ({
  appearance: 'system',
  appLock: false,
  sounds: true,
  vibration: true,
  async load() {
    const [appearance, sounds, vibration, appLock] = await Promise.all([
      AsyncStorage.getItem(APPEARANCE).catch(() => null),
      AsyncStorage.getItem(SOUNDS).catch(() => null),
      AsyncStorage.getItem(VIBRATION).catch(() => null),
      vault.get(APP_LOCK).catch(() => null),
    ]);
    set({
      appearance: appearance === 'light' || appearance === 'dark' ? appearance : 'system',
      sounds: sounds !== 'off',
      vibration: vibration !== 'off',
      appLock: appLock === 'on',
    });
  },
  setAppearance(appearance) {
    set({ appearance });
    void AsyncStorage.setItem(APPEARANCE, appearance).catch(() => undefined);
  },
  setSounds(sounds) {
    set({ sounds });
    void AsyncStorage.setItem(SOUNDS, sounds ? 'on' : 'off').catch(() => undefined);
  },
  setVibration(vibration) {
    set({ vibration });
    void AsyncStorage.setItem(VIBRATION, vibration ? 'on' : 'off').catch(() => undefined);
  },
  async setAppLock(appLock) {
    if (appLock) await vault.set(APP_LOCK, 'on');
    else await vault.remove(APP_LOCK);
    set({ appLock });
  },
}));
