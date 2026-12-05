import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Button, Icon, IconText, Sheet, Text, type IconName } from '@/components';
import { colors, layout, radius, spacing } from '@/theme';
import { useDriver } from './DriverProvider';
import { locationSettingsHint, requestLocationAccess, type LocationAccess } from './location';
import { requestNotificationAccess } from './push';

type Variant = 'location' | 'notifications';

type Prompt = {
  variant: Variant;
  /** After the system prompt: what the driver allowed, when it is not everything needed. */
  result: { message: string } | null;
};

type PermissionPromptValue = {
  /** D4, location for deliveries. Resolves when the sheet closes; the task then continues. */
  askLocation: () => Promise<void>;
  /** D4, notifications (Android). Resolves when the sheet closes. */
  askNotifications: () => Promise<void>;
};

const PermissionPromptContext = createContext<PermissionPromptValue | null>(null);

const CONTENT: Record<Variant, { icon: IconName; title: string; message: string; steps?: string }> = {
  location: {
    icon: 'navigation',
    title: 'Share your location during deliveries',
    message:
      'Customers can follow you on a map while you carry their order. Your location is shared only between pickup and delivery, including when the app is in the background.',
    steps: locationSettingsHint,
  },
  notifications: {
    icon: 'bell',
    title: 'Get alerts for new deliveries',
    message: "We'll let you know when a delivery is assigned to you or cancelled, even when the app is closed.",
  },
};

/** What the driver sees after the system prompt, when access is not complete (UX.md D4). */
function locationResult(access: LocationAccess): string | null {
  if (access.level === 'none') return "Location is off. Customers can't follow your deliveries.";
  if (access.level === 'foreground') {
    return 'Your location stops updating when the app is in the background. Allow it all the time in Settings.';
  }
  if (access.approximate) {
    return Platform.OS === 'ios'
      ? 'Precise location is off, so customers may see the wrong position.'
      : 'Only your approximate location is allowed, so customers may see the wrong position.';
  }
  return null;
}

/**
 * D4. Permission request: explains why a permission is needed before the system asks, and helps
 * the driver recover when it is refused (UX.md D4, Section 9). "Not now" always lets the task
 * continue.
 */
export function PermissionPromptProvider({ children }: { children: React.ReactNode }) {
  const { refreshLocationAccess, refreshNotificationAccess } = useDriver();
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [busy, setBusy] = useState(false);
  const { width } = useWindowDimensions();
  // Native sheets measure their content's height from its width, so text in a row gets an explicit
  // width to wrap: the sheet's column, less the box padding.
  const stepsWidth = Math.min(width - layout.gutter * 2, layout.maxContentWidth) - spacing.sm * 2;
  const resolver = useRef<(() => void) | null>(null);

  const close = useCallback(() => {
    setPrompt(null);
    setBusy(false);
    const resolve = resolver.current;
    resolver.current = null;
    // Lets the sheet finish closing before the task shows its next dialog.
    setTimeout(() => resolve?.(), 350);
  }, []);

  const open = useCallback((variant: Variant) => {
    resolver.current?.();
    return new Promise<void>((resolve) => {
      resolver.current = resolve;
      setPrompt({ variant, result: null });
    });
  }, []);

  const value = useMemo<PermissionPromptValue>(
    () => ({ askLocation: () => open('location'), askNotifications: () => open('notifications') }),
    [open],
  );

  const onContinue = async () => {
    if (!prompt) return;
    setBusy(true);
    if (prompt.variant === 'notifications') {
      await requestNotificationAccess();
      await refreshNotificationAccess();
      close();
      return;
    }
    const access = await requestLocationAccess();
    await refreshLocationAccess();
    const message = locationResult(access);
    setBusy(false);
    if (message) setPrompt({ variant: 'location', result: { message } });
    else close();
  };

  const content = prompt ? CONTENT[prompt.variant] : null;

  return (
    <PermissionPromptContext.Provider value={value}>
      {children}
      <Sheet visible={!!prompt} onDismiss={close}>
        {prompt && content ? (
          <View style={styles.container}>
            <View style={[styles.badge, prompt.result && styles.badgeWarning]}>
              <Icon
                name={prompt.result ? 'alert' : content.icon}
                size={26}
                color={prompt.result ? colors.warning : colors.ink}
              />
            </View>
            <Text variant="title" accessibilityRole="header">
              {prompt.result ? 'Location sharing is limited' : content.title}
            </Text>
            <Text variant="body" color={colors.textSecondary}>
              {prompt.result ? prompt.result.message : content.message}
            </Text>

            {!prompt.result && content.steps ? (
              <View style={styles.steps}>
                <IconText icon="info" iconSize={18} color={colors.text} iconColor={colors.textSecondary} style={{ width: stepsWidth }}>
                  {content.steps}
                </IconText>
              </View>
            ) : null}

            <View style={styles.actions}>
              {prompt.result ? (
                <>
                  <Button
                    label="Open Settings"
                    onPress={() => {
                      void Linking.openSettings();
                      close();
                    }}
                  />
                  <Button label="Continue without it" variant="text" onPress={close} />
                </>
              ) : (
                <>
                  <Button label="Continue" loading={busy} onPress={() => void onContinue()} />
                  <Button label="Not now" variant="text" disabled={busy} onPress={close} />
                </>
              )}
            </View>
          </View>
        ) : (
          <View />
        )}
      </Sheet>
    </PermissionPromptContext.Provider>
  );
}

export function usePermissionPrompt(): PermissionPromptValue {
  const value = useContext(PermissionPromptContext);
  if (!value) throw new Error('usePermissionPrompt must be used inside PermissionPromptProvider');
  return value;
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  badgeWarning: {
    backgroundColor: colors.warningSurface,
  },
  steps: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  actions: {
    marginTop: spacing.lg,
    gap: spacing.xs,
  },
});
