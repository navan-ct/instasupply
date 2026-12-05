import { BottomSheet, Group, Host, RNHostView } from '@expo/ui/swift-ui';
import { presentationBackground, presentationCornerRadius, presentationDragIndicator } from '@expo/ui/swift-ui/modifiers';
import { StyleSheet, View } from 'react-native';

import { colors, layout, spacing } from '@/theme';
import type { SheetProps } from './Sheet.types';

/** Native bottom sheet (SwiftUI sheet) that fits its content. */
export function Sheet({ visible, onDismiss, children }: SheetProps) {
  return (
    <Host style={styles.host}>
      <BottomSheet
        isPresented={visible}
        onIsPresentedChange={(presented) => {
          if (!presented) onDismiss();
        }}
        fitToContents
      >
        <Group
          modifiers={[
            presentationDragIndicator('visible'),
            presentationCornerRadius(28),
            presentationBackground(colors.background),
          ]}
        >
          <RNHostView matchContents={{ vertical: true }}>
            <View style={styles.content}>{children}</View>
          </RNHostView>
        </Group>
      </BottomSheet>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    width: 1,
    height: 1,
  },
  content: {
    backgroundColor: colors.background,
    paddingHorizontal: layout.gutter,
    paddingTop: spacing.xl,
    // The sheet adds the bottom safe area itself.
    paddingBottom: spacing.xs,
  },
});
