import type { NativeStackNavigationOptions } from 'expo-router/native-stack';

import { colors, fontFamily } from './index';

/** Native header for screens pushed on top of a main section (cart, drop-off point, order). */
export const stackHeaderOptions: NativeStackNavigationOptions = {
  headerShown: true,
  headerTintColor: colors.ink,
  headerTitleStyle: { fontFamily: fontFamily.sans, fontWeight: '700', fontSize: 17, color: colors.text },
  headerBackButtonDisplayMode: 'minimal',
  headerShadowVisible: false,
  headerStyle: { backgroundColor: colors.background },
  contentStyle: { backgroundColor: colors.background },
};
