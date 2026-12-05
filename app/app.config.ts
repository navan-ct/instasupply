import type { ConfigContext, ExpoConfig } from 'expo/config';

/** Firebase config for push notifications on Android (PLAN.md Section 5.3). Kept out of git. */
const GOOGLE_SERVICES_FILE = './google-services.json';

// The app's TypeScript setup has no Node types; this file runs in Node when the config is read.
declare function require(id: 'node:fs'): { existsSync: (path: string) => boolean };
const { existsSync } = require('node:fs');

/**
 * Adds the settings that come from the environment to app.json. The Google Maps key is public (it
 * ships in the app) but is restricted to this app's package and signing certificate
 * (PLAN.md Section 6). iOS uses Apple Maps and needs no key.
 */
export default ({ config, projectRoot }: ConfigContext): ExpoConfig => {
  const hasFirebase = existsSync(`${projectRoot}/${GOOGLE_SERVICES_FILE}`);
  return {
    ...(config as ExpoConfig),
    android: {
      ...config.android,
      ...(hasFirebase ? { googleServicesFile: GOOGLE_SERVICES_FILE } : {}),
    },
    plugins: [
      ...(config.plugins ?? []),
      ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY ?? '' }],
    ],
  };
};
