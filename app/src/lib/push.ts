/**
 * Push notifications on phones: ask once, save the phone's Expo push address with
 * the account, and open the right screen when a notification is tapped. The
 * server sends them (see supabase/migrations/20261227000000_push.sql). Nothing
 * happens on the web, in a simulator, or before the app is linked to an Expo project.
 */
import { useEffect } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { supabase } from './supabase';

const native = Platform.OS === 'ios' || Platform.OS === 'android';

if (native) {
  // While the app is open, invitations show as the app's own pop-up instead.
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      const kind = (n.request.content.data as { kind?: string } | undefined)?.kind;
      const quiet = kind === 'table-invite';
      return { shouldShowBanner: !quiet, shouldShowList: true, shouldPlaySound: !quiet, shouldSetBadge: false };
    },
  });
}

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId;
}

/** Ask for permission (once) and save this phone's push address. */
export async function registerForPush(): Promise<void> {
  if (!native || !supabase || !Device.isDevice) return;
  const id = projectId();
  if (!id) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Invitations and friends',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
  await supabase.rpc('save_push_token', { p_token: token });
}

/** Forget this phone's push address (when logging out). */
export async function forgetPush(): Promise<void> {
  if (!native || !supabase) return;
  await supabase.rpc('save_push_token', { p_token: null });
}

/** Register while signed in with notifications on, and follow taps on notifications. */
export function usePush(signedIn: boolean, wanted: boolean, onInvite: () => void) {
  useEffect(() => {
    if (signedIn && wanted) registerForPush().catch(() => {});
  }, [signedIn, wanted]);

  useEffect(() => {
    if (!native || !signedIn) return;
    const open = (data: Record<string, unknown> | undefined) => {
      const kind = data?.kind;
      if (kind === 'table-invite') onInvite();
      else if (kind === 'friend-request' || kind === 'friend-accepted') router.navigate('/friends');
    };
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data));
    // The app was opened by tapping a notification.
    Notifications.getLastNotificationResponseAsync().then((r) => { if (r) open(r.notification.request.content.data); }).catch(() => {});
    return () => sub.remove();
  }, [signedIn]);
}
