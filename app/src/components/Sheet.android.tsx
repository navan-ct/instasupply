import { Host, ModalBottomSheet, RNHostView, type ModalBottomSheetRef } from '@expo/ui/jetpack-compose';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, layout, spacing } from '@/theme';
import type { SheetProps } from './Sheet.types';

/** Native bottom sheet (Compose ModalBottomSheet) that fits its content. */
export function Sheet({ visible, onDismiss, children }: SheetProps) {
  const ref = useRef<ModalBottomSheetRef>(null);
  // Stays mounted while the sheet slides away after `visible` turns false.
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible || !mounted) return;
    let cancelled = false;
    const sheet = ref.current;
    void (sheet ? sheet.hide() : Promise.resolve()).finally(() => {
      if (!cancelled) setMounted(false);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, mounted]);

  if (!mounted) return null;

  return (
    <Host style={styles.host}>
      <ModalBottomSheet
        ref={ref}
        onDismissRequest={() => {
          setMounted(false);
          onDismiss();
        }}
        skipPartiallyExpanded
        containerColor={colors.background}
        contentColor={colors.text}
        scrimColor="rgba(10,10,10,0.4)"
      >
        <RNHostView matchContents={{ vertical: true }}>
          <View style={styles.content}>{children}</View>
        </RNHostView>
      </ModalBottomSheet>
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
    paddingTop: spacing.xs,
    paddingBottom: spacing.lg,
  },
});
