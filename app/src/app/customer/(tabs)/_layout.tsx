import { NativeTabs } from 'expo-router/native-tabs';

import { colors, fontFamily } from '@/theme';

/** The customer's main sections: Shop, Orders and Account (UX.md Section 3.2). */
export default function CustomerTabs() {
  return (
    <NativeTabs
      tintColor={colors.ink}
      iconColor={{ default: colors.textMuted, selected: colors.ink }}
      labelStyle={{ default: { fontFamily: fontFamily.sans, fontWeight: '600', color: colors.textMuted }, selected: { fontFamily: fontFamily.sans, fontWeight: '700', color: colors.ink } }}
      backgroundColor={colors.background}
      indicatorColor={colors.surfacePressed}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={{ default: 'storefront', selected: 'storefront.fill' }} md="storefront" />
        <NativeTabs.Trigger.Label>Shop</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="orders">
        <NativeTabs.Trigger.Icon sf={{ default: 'shippingbox', selected: 'shippingbox.fill' }} md="receipt_long" />
        <NativeTabs.Trigger.Label>Orders</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account">
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} md="account_circle" />
        <NativeTabs.Trigger.Label>Account</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
