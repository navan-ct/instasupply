import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, layout, spacing } from '@/theme';

type ScreenProps = {
  children: React.ReactNode;
  /** Content pinned below the scrolling area, above the keyboard. */
  footer?: React.ReactNode;
  /** Content above the scrolling area, such as the offline notice. */
  header?: React.ReactNode;
  /** Centres the content vertically when it is shorter than the screen. */
  centered?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  /** Safe-area edges to pad. Screens under a native header or above the tab bar leave those out. */
  edges?: Edge[];
  /** Pull-to-refresh (UX.md Section 4.4). */
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Lets content scroll under a native tab bar or header. */
  automaticInsets?: boolean;
};

/**
 * Page frame for every screen: safe areas, keyboard avoidance, scrolling, and a centred column
 * that stops growing on wide screens.
 */
export function Screen({
    children,
    footer,
    header,
    centered = false,
    contentStyle,
    edges = ['top', 'bottom', 'left', 'right'],
    refreshing,
    onRefresh,
    automaticInsets = false,
}: ScreenProps) {
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {header}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.scrollContent, centered && styles.centered]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior={automaticInsets ? 'automatic' : 'never'}
          refreshControl={
            onRefresh ? (
              <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.textMuted} colors={[colors.ink]} />
            ) : undefined
          }
        >
          <View style={[styles.column, contentStyle]}>{children}</View>
        </ScrollView>
        {footer ? (
          <View style={styles.footer}>
            <View style={styles.column}>{footer}</View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: layout.gutter,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  centered: {
    justifyContent: 'center',
  },
  column: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
  },
  footer: {
    paddingHorizontal: layout.gutter,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    backgroundColor: colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
