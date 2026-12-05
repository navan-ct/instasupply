import type { EventSubscription } from 'expo';

import BatteryModule from './src/BatteryModule';
import type { BatteryState } from './src/Battery.types';

export type { BatteryState } from './src/Battery.types';

/** Reads the battery level and whether Low Power Mode (iOS) or Battery Saver (Android) is on. */
export function getBatteryStateAsync(): Promise<BatteryState> {
  return BatteryModule.getStateAsync();
}

/** Calls `listener` whenever the level or the low-power setting changes. */
export function addBatteryListener(listener: (state: BatteryState) => void): EventSubscription {
  return BatteryModule.addListener('onChange', listener);
}
