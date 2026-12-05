import { NativeTabs } from 'expo-router/native-tabs';

import { colors, fontFamily } from '@/theme';

/** The driver's main sections: Deliveries and Account (UX.md Section 3.2). */
export default function DriverTabs() {
  return (
    <NativeTabs
      tintColor={colors.ink}
      iconColor={{ default: colors.textMuted, selected: colors.ink }}
      labelStyle={{
        default: { fontFamily: fontFamily.sans, fontWeight: '600', color: colors.textMuted },
        selected: { fontFamily: fontFamily.sans, fontWeight: '700', color: colors.ink },
      }}
      backgroundColor={colors.background}
      indicatorColor={colors.surfacePressed}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={{ default: 'shippingbox', selected: 'shippingbox.fill' }} md="local_shipping" />
        <NativeTabs.Trigger.Label>Deliveries</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account">
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} md="account_circle" />
        <NativeTabs.Trigger.Label>Account</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
