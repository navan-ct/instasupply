export type BatteryState = {
  /** Between 0 and 1, or null when the device cannot report it. */
  level: number | null;
  /** Low Power Mode on iOS, Battery Saver on Android. */
  lowPowerMode: boolean;
};

export type BatteryEvents = {
  onChange: (state: BatteryState) => void;
};
