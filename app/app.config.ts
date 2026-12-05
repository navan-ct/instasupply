import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Adds the settings that come from the environment to app.json. The Google Maps key is public (it
 * ships in the app) but is restricted to this app's package and signing certificate
 * (PLAN.md Section 6). iOS uses Apple Maps and needs no key.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  plugins: [
    ...(config.plugins ?? []),
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY ?? '' }],
  ],
});
