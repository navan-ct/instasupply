import { Platform, StyleSheet, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';

import { colors, radius } from '@/theme';
import { DropoffPinView, StoreMarkerView } from './Markers';

type Point = { latitude: number; longitude: number };

/** Region that shows both points with some margin. */
export function regionFor(points: Point[], minDelta = 0.02) {
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max(minDelta, (maxLat - minLat) * 1.8),
    longitudeDelta: Math.max(minDelta, (maxLng - minLng) * 1.8),
  };
}

export const mapProvider = Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined;

/**
 * A small, non-interactive map with the drop-off pin and the store. The distance and the source are
 * always given as text next to it (UX.md Section 4.9).
 */
export function MapPreview({ dropoff, store, height = 132 }: { dropoff: Point; store?: Point | null; height?: number }) {
  const points = store ? [dropoff, store] : [dropoff];
  return (
    <View
      style={[styles.frame, { height }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <MapView
        provider={mapProvider}
        style={StyleSheet.absoluteFill}
        initialRegion={regionFor(points, 0.01)}
        region={regionFor(points, 0.01)}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        liteMode
        showsPointsOfInterests={false}
        showsCompass={false}
      >
        {store ? (
          <Marker coordinate={store} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <StoreMarkerView />
          </Marker>
        ) : null}
        <Marker coordinate={dropoff} anchor={{ x: 0.5, y: 1 }} tracksViewChanges={false}>
          <DropoffPinView size={34} />
        </Marker>
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
});
