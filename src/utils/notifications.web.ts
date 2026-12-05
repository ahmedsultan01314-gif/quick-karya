// Web notification implementation without importing native expo-notifications
import { getApiUrl } from '../config';
import { saveWorkerNotificationToCloud, normalizePhone10 } from '../firebase';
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
const deliveredNotificationIds = new Set<string>();

export function markNotificationIdDelivered(id?: string): void {
  if (!id || typeof id !== 'string') return;
  const clean = id.trim();
  if (!clean) return;
  deliveredNotificationIds.add(clean);
  if (deliveredNotificationIds.size > 150) {
    const first = deliveredNotificationIds.values().next().value;
    if (first) deliveredNotificationIds.delete(first);
  }
}

export function hasNotificationIdBeenDelivered(id?: string): boolean {
  if (!id || typeof id !== 'string') return false;
  return deliveredNotificationIds.has(id.trim());
}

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

export function getWebNotificationPermission(): 'granted' | 'denied' | 'default' | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestWebNotificationPermission(): Promise<'granted' | 'denied' | 'default' | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function triggerIncomingWorkerLocalNotification(notif: WorkerNotification): Promise<void> {
  if (notif.id && hasNotificationIdBeenDelivered(notif.id)) {
    return;
  }
  markNotificationIdDelivered(notif.id);
  dispatchInAppBanner(notif.title, notif.message, 'call');
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([200, 100, 200]);
    }
  } catch {
    // Ignore vibration errors
  }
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
    workerCode?: string;
    workerEmail?: string;
    userId?: string;
    customerId?: string;
    callerEmail?: string;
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
  const notificationId = `wn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const workerAlertTitle = 'Quick Karya — New Work Inquiry';
  const workerAlertBody = isGpsShare
    ? `${callerName}${locClause} shared a GPS location pin regarding ${trade} work.`
    : `${callerName}${locClause} is calling you regarding ${trade} work.`;

  const bannerTitle = isGpsShare
    ? 'GPS Location & Inquiry Alert Sent'
    : 'Work Inquiry Alert Sent';
  const bannerBody = `Notification sent to ${workerName} regarding ${trade} work.`;

  dispatchInAppBanner(bannerTitle, bannerBody, 'call');

  const cleanWorkerPhone10 = normalizePhone10(workerPhone);
  if (cleanWorkerPhone10) {
    saveWorkerNotificationToCloud({
      id: notificationId,
      workerId: extra?.workerId || `w_${cleanWorkerPhone10}`,
      workerUserId: extra?.userId,
      workerCode: extra?.workerCode,
      workerEmail: extra?.workerEmail,
      workerPhone: workerPhone || `+91${cleanWorkerPhone10}`,
      workerPhoneNormalized: cleanWorkerPhone10,
      workerName: workerName || 'Artisan',
      workerCategory: trade,
      customerId: extra?.customerId,
      customerName: callerName,
      customerPhone: callerPhone || undefined,
      callerEmail: extra?.callerEmail,
      actionType,
      title: workerAlertTitle,
      message: workerAlertBody,
      location: cleanLoc || undefined,
      read: false,
      createdAt: new Date().toISOString()
    }).catch(() => {});
  }

  try {
    await fetch(getApiUrl('/api/notifications/notify-worker'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        notificationId,
        workerId: extra?.workerId,
        workerCode: extra?.workerCode,
        workerEmail: extra?.workerEmail,
        userId: extra?.userId,
        workerName,
        workerPhone,
        pushToken: extra?.pushToken,
        category: trade,
        customerId: extra?.customerId,
        customerName: callerName,
        customerPhone: callerPhone,
        callerEmail: extra?.callerEmail,
        location: cleanLoc || undefined,
        actionType,
        title: workerAlertTitle,
        message: workerAlertBody
      })
    });
  } catch (err) {
    console.warn('Failed to dispatch targeted push notification to worker:', err);
  }
}
