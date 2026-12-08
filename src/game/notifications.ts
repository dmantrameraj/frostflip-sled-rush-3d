import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { SLEDS } from './config';
import type { SaveData } from '../types/game';

export interface ReminderPayload {
  id: number;
  title: string;
  body: string;
  triggerAt: Date;
}

const REMINDER_IDS = [101, 102];

/**
 * Builds non-spammy 24h & 48h retention reminders tailored to the player's
 * current sled progress and best Endless score.
 */
export function buildReminderPayloads(save: SaveData, nowMs = Date.now()): ReminderPayload[] {
  const nextSled = SLEDS.find((s) => !save.ownedSleds.includes(s.id));
  const coinsLeft = nextSled ? Math.max(0, nextSled.costCoins - save.coins) : 0;

  const comebackBody =
    nextSled && coinsLeft > 0
      ? `Only ${coinsLeft} more coins to unlock ${nextSled.name}!`
      : nextSled
        ? `${nextSled.name} is ready to unlock in your Garage!`
        : save.bestEndlessMeters > 0
          ? `Think you can beat your ${save.bestEndlessMeters}m Avalanche record?`
          : 'Hit the icy slopes for a quick downhill run!';

  return [
    {
      id: 101,
      title: 'Daily Frost Chest Ready!',
      body: 'Claim your free daily coins & gems in FrostFlip: Sled Rush.',
      triggerAt: new Date(nowMs + 24 * 60 * 60 * 1000),
    },
    {
      id: 102,
      title: 'Time to Surf the Slopes!',
      body: comebackBody,
      triggerAt: new Date(nowMs + 48 * 60 * 60 * 1000),
    },
  ];
}

class NotificationService {
  public async requestPermissionAndEnable(save: SaveData): Promise<boolean> {
    save.notificationsPrompted = true;

    if (Capacitor.isNativePlatform()) {
      try {
        const perm = await LocalNotifications.checkPermissions();
        let display = perm.display;
        if (display !== 'granted') {
          const req = await LocalNotifications.requestPermissions();
          display = req.display;
        }
        save.notificationsEnabled = display === 'granted';
        if (save.notificationsEnabled) {
          await this.syncSchedules(save);
        }
        return save.notificationsEnabled;
      } catch {
        save.notificationsEnabled = false;
        return false;
      }
    }

    // Web / PWA fallback
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        if (Notification.permission === 'default') {
          await Notification.requestPermission();
        }
      } catch {
        // Ignore restricted webview notification errors; keep user opt-in state.
      }
    }
    save.notificationsEnabled = true;
    await this.syncSchedules(save);
    return true;
  }

  public async disable(save: SaveData): Promise<void> {
    save.notificationsEnabled = false;
    save.notificationsPrompted = true;
    if (Capacitor.isNativePlatform()) {
      try {
        await LocalNotifications.cancel({
          notifications: REMINDER_IDS.map((id) => ({ id })),
        });
      } catch {
        // Ignore cancellation errors if none pending.
      }
    }
  }

  public async syncSchedules(save: SaveData): Promise<void> {
    if (!save.notificationsEnabled) return;
    if (!Capacitor.isNativePlatform()) return;

    const payloads = buildReminderPayloads(save);
    try {
      await LocalNotifications.cancel({
        notifications: REMINDER_IDS.map((id) => ({ id })),
      });
    } catch {
      // Ignore if no prior reminders exist.
    }

    try {
      await LocalNotifications.schedule({
        notifications: payloads.map((p) => ({
          id: p.id,
          title: p.title,
          body: p.body,
          schedule: { at: p.triggerAt, allowWhileIdle: true },
        })),
      });
    } catch {
      // Ignore scheduling failures when OS restricts alarms/notifications.
    }
  }

  public async triggerTestPreview(save: SaveData): Promise<ReminderPayload> {
    const [, comeback] = buildReminderPayloads(save);
    const preview: ReminderPayload = {
      ...comeback,
      triggerAt: new Date(Date.now() + 2000),
    };

    if (Capacitor.isNativePlatform()) {
      try {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: 199,
              title: preview.title,
              body: preview.body,
              schedule: { at: preview.triggerAt },
            },
          ],
        });
      } catch {
        // Fallback to in-app preview toast handled by UI.
      }
    } else if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(preview.title, { body: preview.body });
      } catch {
        // Fallback to in-app preview banner.
      }
    }

    return preview;
  }
}

export const notifications = new NotificationService();
