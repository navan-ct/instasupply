import { NativeModule, requireNativeModule } from 'expo';

import type { BatteryEvents, BatteryState } from './Battery.types';

declare class BatteryNativeModule extends NativeModule<BatteryEvents> {
  getStateAsync(): Promise<BatteryState>;
}

/** Our own Swift and Kotlin module (modules/battery/ios and android). */
export default requireNativeModule<BatteryNativeModule>('Battery');
