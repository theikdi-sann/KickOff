import { useEffect } from 'react';
import { localeFromTag } from '@kickoff/shared';
import { useTenantDisplay } from '@/lib/display';
import { configurePushNotifications, registerPushDevice, subscribeToNotificationTaps } from '@/lib/push';
import { useApp } from '@/lib/store';

/**
 * Registers the device once the user is signed in and keeps notification taps
 * routed to the right screen. Renders nothing.
 */
export function PushRegistrar() {
  const { profile } = useApp();
  const display = useTenantDisplay();
  const locale = localeFromTag(display.locale);

  useEffect(() => {
    void configurePushNotifications();
    const subscription = subscribeToNotificationTaps();
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!profile) return;
    void registerPushDevice(locale);
  }, [profile, locale]);

  return null;
}
