// Web notification implementation without importing native expo-notifications
import { getApiUrl } from '../config';
import type { WorkerNotification } from '../types';

export type NotificationBannerData = {
  id: string;
  title: string;
  body: string;
  type?: 'success' | 'call' | 'info';
  timestamp: number;
};

type BannerListener = (banner: NotificationBannerData) => void;
const bannerListeners = new Set<BannerListener>();

export function subscribeToNotificationBanners(listener: BannerListener) {
  bannerListeners.add(listener);
  return () => {
    bannerListeners.delete(listener);
  };
}

function dispatchInAppBanner(title: string, body: string, type: 'success' | 'call' | 'info' = 'info') {
  const banner: NotificationBannerData = {
    id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    title,
    body,
    type,
    timestamp: Date.now()
  };
  bannerListeners.forEach((listener) => {
    try {
      listener(banner);
    } catch (e) {
      console.warn('Notification banner error:', e);
    }
  });
}

export async function setupNotifications() {
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore
      }
    }
  }
}

export async function registerForWorkerPushTokenAsync(): Promise<string | null> {
  return null;
}

export async function triggerIncomingWorkerLocalNotification(notif: WorkerNotification): Promise<void> {
  dispatchInAppBanner(notif.title, notif.message, 'call');
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(notif.title, {
        body: notif.message,
        icon: '/assets/icon.png'
      });
    } catch {
      // Fallback
    }
  }
}

export async function triggerRegistrationNotification(workerName: string, category: string) {
  const title = '🎉 Profile Registered Successfully!';
  const body = `Welcome ${workerName}! Your profile is now live in the Quick Karya ${category} proximity directory.`;

  dispatchInAppBanner(title, body, 'success');

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: '/assets/icon.png'
      });
    } catch {
      // Fallback
    }
  }
}

function cleanLocationLabel(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const liveMatch = trimmed.match(/^Live GPS Area\s*\((.+)\)$/i);
  return liveMatch ? liveMatch[1].trim() : trimmed;
}

export async function triggerCallWorkerNotification(
  workerName: string,
  workerPhone: string,
  category?: string,
  customerName?: string,
  customerPhone?: string,
  actionType: 'call' | 'gps_share' = 'call',
  extra?: {
    workerId?: string;
    userId?: string;
    customerId?: string;
    location?: string;
    pushToken?: string;
  }
) {
  const callerName = (customerName || 'A customer').trim() || 'A customer';
  const callerPhone = (customerPhone || '').trim();
  const isGpsShare = actionType === 'gps_share';
  const trade = category || 'Service';
  const cleanLoc = cleanLocationLabel(extra?.location);
  const locClause = cleanLoc ? ` from ${cleanLoc}` : '';

  const workerAlertTitle = 'Quick Karya — New Work Inquiry';
  const workerAlertBody = isGpsShare
    ? `${callerName}${locClause} shared a GPS location pin for ${trade} work.`
    : `${callerName}${locClause} is calling you for ${trade} work.`;

  const bannerTitle = isGpsShare
    ? 'GPS Location & Inquiry Alert Sent'
    : 'Work Inquiry Alert Sent';
  const bannerBody = `Notification sent to ${workerName} for ${trade} work.`;

  dispatchInAppBanner(bannerTitle, bannerBody, 'call');

  try {
    await fetch(getApiUrl('/api/notifications/notify-worker'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        workerId: extra?.workerId,
        userId: extra?.userId,
        workerName,
        workerPhone,
        pushToken: extra?.pushToken,
        category: trade,
        customerId: extra?.customerId,
        customerName: callerName,
        customerPhone: callerPhone,
        location: cleanLoc || undefined,
        actionType,
        title: workerAlertTitle,
        message: workerAlertBody,
        skipFirestoreWrite: true
      })
    });
  } catch (err) {
    console.warn('Failed to dispatch targeted push notification to worker:', err);
  }
}
