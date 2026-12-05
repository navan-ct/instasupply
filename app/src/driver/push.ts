import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import { Linking, Platform } from 'react-native';

import { supabase } from '@/lib/supabase';
import type { DeliveryEvent } from './types';

/**
 * Push notifications for drivers on Android (PLAN.md Section 5.3, UX.md Section 8). iOS has no
 * push notifications in this build; drivers there learn about deliveries through Realtime.
 */
export const pushSupported = Platform.OS === 'android';

/** The channel FCM messages are sent to (supabase/functions/_shared/fcm.ts). */
export const DELIVERIES_CHANNEL = 'deliveries';

/** Set once the app has asked for the notification permission on this device (UX.md D1, step 3). */
const ASKED_KEY = 'instasupply.driver.notifications-asked';

export type PushPayload = { deliveryId: string; event: DeliveryEvent };

export function readPayload(data: unknown): PushPayload | null {
  const d = (data ?? {}) as Record<string, unknown>;
  const deliveryId = typeof d.delivery_id === 'string' ? d.delivery_id : null;
  const event = d.event === 'assigned' || d.event === 'cancelled' ? d.event : null;
  return deliveryId && event ? { deliveryId, event } : null;
}

// While the app is open, the app shows its own in-app alert instead of a system notification
// (UX.md Section 8.1, "Open").
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function ensureChannel() {
  if (!pushSupported) return;
  await Notifications.setNotificationChannelAsync(DELIVERIES_CHANNEL, {
    name: 'Deliveries',
    description: 'New deliveries and cancellations',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 200, 250],
    lightColor: '#0A0A0A',
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
}

let registeredToken: string | null = null;

async function saveToken(token: string) {
  const { error } = await supabase.rpc('register_push_token', { p_token: token });
  if (!error) registeredToken = token;
}

/**
 * Registers this device for the signed-in driver. Safe to call more than once. Does nothing when
 * Firebase is not configured in this build: deliveries still appear in the live list.
 */
export async function registerForPush(): Promise<() => void> {
  if (!pushSupported) return () => undefined;
  try {
    await ensureChannel();
    const { data } = await Notifications.getDevicePushTokenAsync();
    if (typeof data === 'string') await saveToken(data);
  } catch (error) {
    console.warn('Push notifications are not available:', error);
  }
  // FCM can replace the token at any time.
  const subscription = Notifications.addPushTokenListener(({ data }) => {
    if (typeof data === 'string') void saveToken(data);
  });
  return () => subscription.remove();
}

/** Removes this device's token, so a signed-out driver gets no notifications (UX.md D3). */
export async function unregisterFromPush(): Promise<boolean> {
  if (!pushSupported || !registeredToken) return true;
  const { error } = await supabase.rpc('unregister_push_token', { p_token: registeredToken });
  if (error) return false;
  registeredToken = null;
  return true;
}

export type NotificationAccess = { granted: boolean; canAsk: boolean };

export async function getNotificationAccess(): Promise<NotificationAccess> {
  if (!pushSupported) return { granted: true, canAsk: false };
  try {
    const status = await Notifications.getPermissionsAsync();
    return { granted: status.granted, canAsk: status.canAskAgain };
  } catch {
    return { granted: false, canAsk: false };
  }
}

export async function wasNotificationAccessAsked(): Promise<boolean> {
  return (await Storage.getItemAsync(ASKED_KEY).catch(() => null)) === 'yes';
}

/** Shows the system prompt, or opens Settings when the system will no longer show it. */
export async function requestNotificationAccess(): Promise<NotificationAccess> {
  await Storage.setItemAsync(ASKED_KEY, 'yes').catch(() => undefined);
  const before = await getNotificationAccess();
  if (before.granted) return before;
  if (!before.canAsk) {
    await Linking.openSettings();
    return before;
  }
  try {
    // The channel must exist before Android 13 shows the prompt.
    await ensureChannel();
    const status = await Notifications.requestPermissionsAsync();
    return { granted: status.granted, canAsk: status.canAskAgain };
  } catch {
    return getNotificationAccess();
  }
}

// --- Opening a delivery from a notification -------------------------------------------------------

/**
 * A delivery the driver tapped a notification for, waiting to be opened. If the user must sign in
 * first, it opens after sign-in, and only if the user is a driver (UX.md A1, step 4).
 */
let pendingTap: string | null = null;
const tapListeners = new Set<() => void>();

let lastTapAt = 0;

function setPendingTap(deliveryId: string | null) {
  pendingTap = deliveryId;
  lastTapAt = Date.now();
  tapListeners.forEach((listener) => listener());
}

export function takePendingTap(): string | null {
  const id = pendingTap;
  pendingTap = null;
  return id;
}

export function clearPendingTap() {
  pendingTap = null;
}

export function onPendingTap(listener: () => void): () => void {
  tapListeners.add(listener);
  return () => tapListeners.delete(listener);
}

/** True when a notification was tapped in the last few seconds, even if its delivery is already open. */
export const tappedRecently = () => pendingTap !== null || Date.now() - lastTapAt < 3000;

const handledResponses = new Set<string>();

function handleResponse(response: Notifications.NotificationResponse | null) {
  if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
  const id = response.notification.request.identifier;
  if (handledResponses.has(id)) return;
  handledResponses.add(id);
  const payload = readPayload(response.notification.request.content.data);
  if (payload) setPendingTap(payload.deliveryId);
}

/** Listens for notification taps, including the tap that started the app (UX.md Section 8.1). */
export function listenForTaps(): () => void {
  if (!pushSupported) return () => undefined;
  void Notifications.getLastNotificationResponseAsync()
    .then(handleResponse)
    .catch(() => undefined);
  const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
  return () => subscription.remove();
}

/** Notifications that arrive while the app is open. They become in-app alerts. */
export function listenForForegroundPushes(listener: (payload: PushPayload) => void): () => void {
  if (!pushSupported) return () => undefined;
  const subscription = Notifications.addNotificationReceivedListener((notification) => {
    const payload = readPayload(notification.request.content.data);
    if (payload) listener(payload);
  });
  return () => subscription.remove();
}
