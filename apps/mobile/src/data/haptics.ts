import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { usePreferences } from './preferences';

const { AndroidHaptics, ImpactFeedbackStyle, NotificationFeedbackType } = Haptics;

/** Android's own feedback constants are crisper than its vibrator, and follow the phone's touch settings. */
const play = (android: Haptics.AndroidHaptics, ios: () => Promise<void>) => () => {
  if (Platform.OS === 'web' || !usePreferences.getState().vibration) return;
  (Platform.OS === 'android' ? Haptics.performAndroidHapticsAsync(android) : ios()).catch(() => undefined);
};

/** One feel for each kind of event, so they can be told apart without looking. */
export const haptic = {
  key: play(AndroidHaptics.Keyboard_Tap, () => Haptics.impactAsync(ImpactFeedbackStyle.Soft)),
  tap: play(AndroidHaptics.Segment_Tick, () => Haptics.selectionAsync()),
  press: play(AndroidHaptics.Context_Click, () => Haptics.impactAsync(ImpactFeedbackStyle.Light)),
  /** A detent passed while dragging. */
  tick: play(AndroidHaptics.Clock_Tick, () => Haptics.selectionAsync()),
  /** Far enough: letting go now will do it. */
  armed: play(AndroidHaptics.Gesture_End, () => Haptics.impactAsync(ImpactFeedbackStyle.Rigid)),
  commit: play(AndroidHaptics.Long_Press, () => Haptics.impactAsync(ImpactFeedbackStyle.Heavy)),
  success: play(AndroidHaptics.Confirm, () => Haptics.notificationAsync(NotificationFeedbackType.Success)),
  warning: play(AndroidHaptics.Reject, () => Haptics.notificationAsync(NotificationFeedbackType.Warning)),
  error: play(AndroidHaptics.Reject, () => Haptics.notificationAsync(NotificationFeedbackType.Error)),
};
