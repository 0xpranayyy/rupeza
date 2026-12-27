import type { PaymentStatus } from '@rupeza/core';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';
import { haptic } from './haptics';
import { usePreferences } from './preferences';

const SOUNDS = {
  paid: require('../../assets/sound/paid.wav') as number,
  sent: require('../../assets/sound/sent.wav') as number,
  waiting: require('../../assets/sound/waiting.wav') as number,
  failed: require('../../assets/sound/failed.wav') as number,
  scanned: require('../../assets/sound/scanned.wav') as number,
};
type Sound = keyof typeof SOUNDS;

let players: Record<Sound, AudioPlayer> | null = null;

/** Loaded once, before the first payment, so a sound never trails the moment it belongs to. */
export function loadSounds() {
  if (Platform.OS === 'web' || players) return;
  try {
    // Never interrupts music, and stays quiet when an iPhone is on silent.
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
    players = Object.fromEntries(
      Object.entries(SOUNDS).map(([name, source]) => [name, createAudioPlayer(source)]),
    ) as Record<Sound, AudioPlayer>;
  } catch {
    // A phone that can't play sounds can still pay.
    players = null;
  }
}

function sound(name: Sound) {
  const player = players?.[name];
  if (!player || !usePreferences.getState().sounds) return;
  player
    .seekTo(0)
    .then(() => player.play())
    .catch(() => undefined);
}

/** When the line reaches the other side, or breaks. Sound and touch arrive with it, not before. */
export const LANDING = 240;

const RESULT: Record<PaymentStatus, [Sound, () => void]> = {
  CREATED: ['waiting', haptic.tap],
  AWAITING_PIN: ['waiting', haptic.tap],
  PENDING: ['waiting', haptic.tap],
  SUCCESS: ['paid', haptic.success],
  FAILED: ['failed', haptic.error],
  DECLINED: ['failed', haptic.error],
  REVERSED: ['waiting', haptic.warning],
};

export const feedback = {
  scanned() {
    haptic.armed();
    sound('scanned');
  },
  sent() {
    haptic.commit();
    sound('sent');
  },
  result(status: PaymentStatus) {
    const [name, touch] = RESULT[status];
    setTimeout(() => {
      touch();
      sound(name);
    }, LANDING);
  },
  preview: () => sound('paid'),
};
