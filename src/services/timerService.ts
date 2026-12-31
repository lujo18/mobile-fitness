import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { TimerFeedback } from '@/types/domain';

let configured = false;

export function configureNotificationsOnce() {
  if (configured || Platform.OS === 'web') return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function requestNotificationPermissionLazy(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  configureNotificationsOnce();
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

export async function scheduleRestNotification(
  durationSec: number,
  exerciseName: string,
  feedback: TimerFeedback,
  soundPreset: 'classic' | 'pulse' | 'vibrate' | 'silent' = 'classic'
): Promise<string | null> {
  if (Platform.OS === 'web' || durationSec <= 0 || feedback === 'silent' || soundPreset === 'silent') return null;
  try {
    const granted = await requestNotificationPermissionLazy();
    if (!granted) return null;
    const playSound =
      (feedback === 'both' || feedback === 'sound') && soundPreset !== 'vibrate';
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: soundPreset === 'pulse' ? 'Set Ready' : 'Rest complete',
        body: `Next set: ${exerciseName}`,
        sound: playSound,
        data: { route: '/workout/active' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(1, Math.round(durationSec)),
      },
    });
    return id;
  } catch {
    return null;
  }
}

export async function cancelScheduledNotification(id: string | null | undefined): Promise<void> {
  if (Platform.OS === 'web' || !id) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // Ignore already-fired notifications
  }
}

export async function scheduleMorningCheckNotification(
  dueAtIso: string,
  anchorNames: string[],
  tendonIds: string[] = []
): Promise<string | null> {
  if (Platform.OS === 'web' || anchorNames.length === 0) return null;
  try {
    const granted = await requestNotificationPermissionLazy();
    if (!granted) return null;
    const seconds = Math.max(60, Math.round((Date.parse(dueAtIso) - Date.now()) / 1000));
    const label = anchorNames.slice(0, 2).join(' & ');
    return await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Quick 24h joint check',
        body: `How do ${label} feel this morning? Tap for a 3-second check-in.`,
        sound: false,
        data: { route: '/(tabs)', openCheckTendonIds: tendonIds },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds,
      },
    });
  } catch {
    return null;
  }
}

export function triggerCueHaptic(kind: 'tap' | 'complete' | 'warning' | 'pr', feedback: TimerFeedback) {
  if (Platform.OS === 'web' || feedback === 'silent' || feedback === 'sound') return;
  if (kind === 'pr') {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setTimeout(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    }, 90);
  } else if (kind === 'complete') {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  } else if (kind === 'warning') {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  } else {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }
}

