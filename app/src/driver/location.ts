import * as Location from 'expo-location';
import Storage from 'expo-sqlite/kv-store';
import * as TaskManager from 'expo-task-manager';
import { AppState, Linking, Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

/**
 * Location sharing while the driver carries an order (PLAN.md Section 5.4).
 *
 * Expo Location delivers positions to a background task, which writes the driver's row in
 * `driver_locations` with an ordinary HTTPS request. On Android the updates run in a foreground
 * service with a permanent notification; on iOS they use the background location mode.
 */
export const LOCATION_TASK = 'instasupply-share-location';

type TaskData = { locations?: Location.LocationObject[] };

// Defined at module scope, so the task exists when the system wakes the app in the background.
TaskManager.defineTask<TaskData>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  // Only the newest position matters; a batch can arrive after the app was suspended.
  const latest = data.locations.reduce((a, b) => (b.timestamp > a.timestamp ? b : a));
  await writeLocation(latest);
});

async function writeLocation(location: Location.LocationObject) {
  try {
    // Renews the token if it has expired while the app was in the background.
    const { data } = await supabase.auth.getSession();
    const driverId = data.session?.user.id;
    if (!driverId) return;
    await supabase.from('driver_locations').upsert(
      {
        driver_id: driverId,
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy_m: location.coords.accuracy ?? null,
        heading: location.coords.heading != null && location.coords.heading >= 0 ? location.coords.heading : null,
        recorded_at: new Date(location.timestamp).toISOString(),
      },
      { onConflict: 'driver_id' },
    );
  } catch {
    // The next position tries again. A missed update shows as "delayed" on the customer's map.
  }
}

/** What the driver has allowed. "background" is needed for sharing while the app is not open. */
export type LocationAccess = {
  /** none: no access. foreground: only while using the app. background: all the time. */
  level: 'none' | 'foreground' | 'background';
  /** iOS: precise location is off. Android: only approximate location was allowed. */
  approximate: boolean;
  /** False when the system will no longer show its prompt, so only Settings can change it. */
  canAsk: boolean;
};

export async function getLocationAccess(): Promise<LocationAccess> {
  try {
    const foreground = await Location.getForegroundPermissionsAsync();
    const approximate = foreground.ios?.accuracy === 'reduced' || foreground.android?.accuracy === 'coarse';
    if (!foreground.granted) return { level: 'none', approximate: false, canAsk: foreground.canAskAgain };
    const background = await Location.getBackgroundPermissionsAsync();
    return {
      level: background.granted ? 'background' : 'foreground',
      approximate,
      canAsk: background.canAskAgain,
    };
  } catch {
    return { level: 'none', approximate: false, canAsk: false };
  }
}

/**
 * Resolves once a system permission prompt has closed. iOS can show the "Change to Always Allow"
 * prompt after the request has already returned, and the app is inactive while it is on screen.
 */
async function systemPromptClosed(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 500));
  if (AppState.currentState === 'active') return;
  await new Promise<void>((resolve) => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        subscription.remove();
        resolve();
      }
    });
  });
}

/**
 * Shows the system prompts: first "while using the app", then "all the time". Opens Settings
 * instead when the system will no longer show a prompt.
 */
export async function requestLocationAccess(): Promise<LocationAccess> {
  const before = await getLocationAccess();
  if (before.level === 'background' && !before.approximate) return before;
  if (!before.canAsk) {
    await Linking.openSettings();
    return before;
  }
  try {
    if (before.level === 'none') {
      const foreground = await Location.requestForegroundPermissionsAsync();
      await systemPromptClosed();
      if (!foreground.granted) return getLocationAccess();
    }
    await Location.requestBackgroundPermissionsAsync();
    await systemPromptClosed();
  } catch {
    // Reported through the access read below.
  }
  return getLocationAccess();
}

export async function isSharing(): Promise<boolean> {
  try {
    return await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);
  } catch {
    return false;
  }
}

/** Starts sharing. Resolves to false when it could not start. */
export async function startSharing(): Promise<boolean> {
  try {
    if (await isSharing()) return true;
    await Location.startLocationUpdatesAsync(LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      // GPS is enough; Google's "Location Accuracy" consent dialog would interrupt the pickup.
      mayShowUserSettingsDialog: false,
      // About every 5 seconds or 10 metres (PLAN.md Section 5.4).
      timeInterval: 5000,
      distanceInterval: 10,
      deferredUpdatesInterval: 5000,
      pausesUpdatesAutomatically: false,
      activityType: Location.ActivityType.AutomotiveNavigation,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'Sharing your location',
        notificationBody: 'Customers can follow you until you finish your deliveries.',
        notificationColor: '#0A0A0A',
        killServiceOnDestroy: true,
      },
    });
    // Send a first position at once, so the customer does not wait for the driver to move.
    void Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
      .then(writeLocation)
      .catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

export async function stopSharing(): Promise<void> {
  try {
    if (await isSharing()) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  } catch {
    // Already stopped.
  }
}

export const locationSettingsHint =
  Platform.OS === 'ios'
    ? "Choose 'Allow While Using App', then 'Change to Always Allow' when asked."
    : "Choose 'Allow all the time' on the next screen.";

/** Set once the app has asked for location access when going online (UX.md Section 9). */
const ASKED_KEY = 'instasupply.driver.location-asked';

export async function wasLocationAccessAsked(): Promise<boolean> {
  return (await Storage.getItemAsync(ASKED_KEY).catch(() => null)) === 'yes';
}

export async function markLocationAccessAsked(): Promise<void> {
  await Storage.setItemAsync(ASKED_KEY, 'yes').catch(() => undefined);
}
