import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme';
import { Icon } from './Icon';

type ProductImageProps = {
  uri: string | null;
  style?: StyleProp<ViewStyle>;
  /** Greys out the photo, for unavailable products. */
  dimmed?: boolean;
};

/** A product photo, with a placeholder when the photo is missing or fails to load (UX.md C1). */
export function ProductImage({ uri, style, dimmed = false }: ProductImageProps) {
  const [failed, setFailed] = useState(false);
  const showPlaceholder = !uri || failed;
  return (
    <View style={[styles.frame, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {showPlaceholder ? (
        <View style={styles.placeholder}>
          <Icon name="image" size={28} color={colors.placeholder} strokeWidth={1.6} />
        </View>
      ) : (
        <Image
          source={{ uri }}
          style={[StyleSheet.absoluteFill, dimmed && styles.dimmed]}
          contentFit="cover"
          transition={180}
          cachePolicy="memory-disk"
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  placeholder: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: {
    opacity: 0.45,
  },
});
