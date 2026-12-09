import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import type { AppLocale } from '@kickoff/shared';
import { createLogger } from '@kickoff/shared';
import { CLUB_SLUG } from './display';
import { invokeFunction } from './functions';

const log = createLogger('push');

const CHANNEL_ID = 'default';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function projectId(): string | undefined {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ??
    (Constants as { easConfig?: { projectId?: string } }).easConfig?.projectId
  );
}

/** Creates the Android channel and clears the badge on cold start. */
export async function configurePushNotifications() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Matchday',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#0B6B3A',
    });
  }
  await Notifications.setBadgeCountAsync(0).catch(() => undefined);
}

/**
 * Requests permission and registers this device's Expo push token with the
 * build's club. Safe to call repeatedly; the backend upserts by token.
 */
export async function registerPushDevice(locale: AppLocale): Promise<boolean> {
  if (!CLUB_SLUG) return false;
  if (!Device.isDevice) {
    log.info('push.skipped_simulator');
    return false;
  }

  try {
    const current = await Notifications.getPermissionsAsync();
    let status = current.status;
    if (status !== 'granted') {
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    if (status !== 'granted') {
      log.info('push.permission_denied');
      return false;
    }

    const id = projectId();
    if (!id) {
      log.warn('push.missing_project_id');
      return false;
    }

    const token = await Notifications.getExpoPushTokenAsync({ projectId: id });

    await invokeFunction('register-device', {
      body: {
        slug: CLUB_SLUG,
        expoPushToken: token.data,
        platform: Platform.OS,
        locale,
        appVersion: Constants.expoConfig?.version,
      },
    });

    log.info('push.registered', { locale });
    return true;
  } catch (error) {
    log.warn('push.register_failed', { error });
    return false;
  }
}

function openFromData(data: Record<string, unknown> | undefined) {
  if (!data) return;
  const type = typeof data.type === 'string' ? data.type : '';

  if (type === 'match_reminder' && typeof data.matchId === 'string') {
    router.push({ pathname: '/match/[id]', params: { id: data.matchId } });
    return;
  }
  if ((type === 'order_paid' || type === 'refund') && typeof data.ticketId === 'string') {
    router.push({ pathname: '/ticket/[id]', params: { id: data.ticketId } });
    return;
  }
  if (type === 'order_paid' || type === 'refund') {
    router.push('/orders');
    return;
  }
  if (typeof data.route === 'string' && data.route.startsWith('/')) {
    router.push(data.route as never);
  }
}

/** Routes a notification tap to the matching screen. */
export function subscribeToNotificationTaps() {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    openFromData(response.notification.request.content.data as Record<string, unknown>);
  });
}
