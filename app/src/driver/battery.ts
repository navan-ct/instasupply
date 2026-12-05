import { Platform } from 'react-native';

import { getBatteryStateAsync, type BatteryState } from '../../modules/battery';

/** Below this level the driver is warned (PLAN.md Section 5.5). */
export const LOW_BATTERY_LEVEL = 0.2;

export const LOW_POWER_NAME = Platform.OS === 'ios' ? 'Low Power Mode' : 'Battery Saver';

export type Battery = BatteryState | null;

/** Reads the battery once. Resolves to null if the native module cannot report it. */
export async function readBattery(): Promise<Battery> {
  try {
    return await getBatteryStateAsync();
  } catch {
    return null;
  }
}

export const percent = (level: number) => Math.round(level * 100);

export const isLow = (battery: Battery) => battery?.level != null && battery.level < LOW_BATTERY_LEVEL;

/** True when D5 should warn: the level is below 20% or low-power mode is on. An unknown level never warns. */
export function needsWarning(battery: Battery): boolean {
  return !!battery && (isLow(battery) || battery.lowPowerMode);
}

/** The D5 warning text (UX.md D5), or null when no warning is needed. */
export function batteryWarning(battery: Battery): { title: string; message: string } | null {
  if (!battery || !needsWarning(battery)) return null;
  if (!isLow(battery)) {
    return {
      title: `${LOW_POWER_NAME} is on`,
      message: 'It can delay the location updates customers see. Consider turning it off while you deliver.',
    };
  }
  const parts = [
    `Your battery is at ${percent(battery.level!)}%. Sharing your location during deliveries uses more battery, so consider charging your phone.`,
  ];
  if (battery.lowPowerMode) {
    parts.push(`${LOW_POWER_NAME} is also on, which can delay the location updates customers see.`);
  }
  return { title: 'Your battery is low', message: parts.join('\n\n') };
}
