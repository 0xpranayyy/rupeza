import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { vault } from './vault';

export type Appearance = 'system' | 'light' | 'dark';
export type LanguageChoice = 'system' | 'en' | 'hi';

interface Preferences {
  appearance: Appearance;
  language: LanguageChoice;
  /** Kept in the vault, so clearing it takes the same access as reading a secret. */
  appLock: boolean;
  sounds: boolean;
  vibration: boolean;
  load(): Promise<void>;
  setSounds(value: boolean): void;
  setVibration(value: boolean): void;
  setAppearance(value: Appearance): void;
  setLanguage(value: LanguageChoice): void;
  setAppLock(value: boolean): Promise<void>;
}

const APPEARANCE = 'rupeza.appearance';
const LANGUAGE = 'rupeza.language';
const SOUNDS = 'rupeza.sounds';
const VIBRATION = 'rupeza.vibration';
const APP_LOCK = 'rupeza.app-lock';

export const usePreferences = create<Preferences>((set) => ({
  appearance: 'system',
  language: 'system',
  appLock: false,
  sounds: true,
  vibration: true,
  async load() {
    const [appearance, language, sounds, vibration, appLock] = await Promise.all([
      AsyncStorage.getItem(APPEARANCE).catch(() => null),
      AsyncStorage.getItem(LANGUAGE).catch(() => null),
      AsyncStorage.getItem(SOUNDS).catch(() => null),
      AsyncStorage.getItem(VIBRATION).catch(() => null),
      vault.get(APP_LOCK).catch(() => null),
    ]);
    set({
      appearance: appearance === 'light' || appearance === 'dark' ? appearance : 'system',
      language: language === 'en' || language === 'hi' ? language : 'system',
      sounds: sounds !== 'off',
      vibration: vibration !== 'off',
      appLock: appLock === 'on',
    });
  },
  setAppearance(appearance) {
    set({ appearance });
    void AsyncStorage.setItem(APPEARANCE, appearance).catch(() => undefined);
  },
  setLanguage(language) {
    set({ language });
    void AsyncStorage.setItem(LANGUAGE, language).catch(() => undefined);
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
