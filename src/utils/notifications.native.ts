import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform, Vibration } from 'react-native';
import { getApiCandidateUrls } from '../config';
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
      console.warn('Banner listener error:', e);
    }
  });
}

export async function setupNotifications() {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
        priority: Notifications.AndroidNotificationPriority.MAX
      })
    });

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    if (existingStatus !== 'granted') {
      await Notifications.requestPermissionsAsync();
    }

    if (Platform.OS === 'android') {
      const channelConfig = {
        name: 'Quick Karya Work Alerts',
        description: 'Incoming customer calls and work inquiry alerts',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 300, 200, 300],
        enableVibrate: true,
        showBadge: true,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        lightColor: '#FFA500',
        sound: 'default'
      };
      await Notifications.setNotificationChannelAsync('quick-karya-alerts', channelConfig);
      await Notifications.setNotificationChannelAsync('default', channelConfig);
    }
  } catch (err) {
    console.warn('Native notification setup error:', err);
  }
}

export async function registerForWorkerPushTokenAsync(): Promise<string | null> {
  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId =
      (Constants as any)?.expoConfig?.extra?.eas?.projectId ||
      (Constants as any)?.easConfig?.projectId ||
      '2914b087-2f1d-41fa-926f-ffd005769c8c';

    try {
      const tokenRes = await Notifications.getExpoPushTokenAsync({ projectId });
      if (tokenRes?.data) return tokenRes.data;
    } catch (expoTokenErr) {
      console.warn('Expo push token lookup failed, trying device token:', expoTokenErr);
    }

    try {
      const deviceRes = await Notifications.getDevicePushTokenAsync();
      if (typeof deviceRes?.data === 'string' && deviceRes.data.trim()) {
        return deviceRes.data.trim();
      }
    } catch {
      // Ignore if native FCM token is unavailable
    }

    return null;
  } catch (err) {
    console.warn('Push token registration skipped cleanly:', err);
    return null;
  }
}

export async function getWebNotificationPermission(): Promise<'granted' | 'denied' | 'default' | 'unsupported'> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status === 'granted') return 'granted';
    if (status === 'denied') return 'denied';
    return 'default';
  } catch {
    return 'unsupported';
  }
}

export async function requestWebNotificationPermission(): Promise<'granted' | 'denied' | 'default' | 'unsupported'> {
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status === 'granted') return 'granted';
    if (status === 'denied') return 'denied';
    return 'default';
  } catch {
    return 'unsupported';
  }
}

export async function triggerIncomingWorkerLocalNotification(notif: WorkerNotification): Promise<void> {
  if (notif.id && hasNotificationIdBeenDelivered(notif.id)) {
    return;
  }
  markNotificationIdDelivered(notif.id);
  dispatchInAppBanner(notif.title, notif.message, 'call');
  try {
    if (Platform.OS === 'android') {
      Vibration.vibrate([0, 250, 150, 250]);
    }
  } catch {
    // ignore vibration errors
  }
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: notif.title,
        body: notif.message,
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.MAX,
        color: '#FFA500',
        data: {
          url: 'quickkarya://home',
          notificationId: notif.id,
          workerId: notif.workerId,
          customerName: notif.customerName,
          customerPhone: notif.customerPhone,
          category: notif.workerCategory || 'Service',
          actionType: notif.actionType
        }
      },
      trigger: Platform.OS === 'android' ? { channelId: 'quick-karya-alerts' } : null
    });
  } catch (err) {
    console.warn('Could not display local incoming worker notification:', err);
  }
}

export async function triggerRegistrationNotification(workerName: string, category: string) {
  const title = 'Profile Registered Successfully!';
  const body = `Welcome ${workerName}! Your profile is now live in the Quick Karya ${category} directory.`;

  dispatchInAppBanner(title, body, 'success');

  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.HIGH,
        color: '#001F3F',
        data: { url: 'quickkarya://profile' }
      },
      trigger: Platform.OS === 'android' ? { channelId: 'quick-karya-alerts' } : null
    });
  } catch (e) {
    console.warn('Error scheduling native registration notification:', e);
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

  const payload = {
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
  };

  let backendDispatched = false;
  const candidateUrls = getApiCandidateUrls('/api/notifications/notify-worker');
  for (const url of candidateUrls) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (json?.dispatched) {
          backendDispatched = true;
        }
        break;
      }
    } catch {
      // Try next candidate backend URL
    }
  }

  // Resilient direct Expo Push dispatch if backend was unreachable or lacked the token
  if (
    !backendDispatched &&
    extra?.pushToken &&
    (extra.pushToken.startsWith('ExponentPushToken') || extra.pushToken.startsWith('ExpoPushToken'))
  ) {
    try {
      await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          to: extra.pushToken,
          sound: 'default',
          title: workerAlertTitle,
          body: workerAlertBody,
          channelId: 'quick-karya-alerts',
          priority: 'high',
          data: {
            type: 'WORK_INQUIRY',
            url: 'quickkarya://home',
            notificationId,
            workerId: extra?.workerId,
            customerName: callerName,
            customerPhone: callerPhone,
            category: trade,
            location: cleanLoc || undefined,
            actionType
          }
        })
      });
    } catch (err) {
      console.warn('Direct Expo push fallback error:', err);
    }
  }
}
