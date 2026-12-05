import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';

import { colors, radius } from '@/theme';
import { MapMarker } from './MapMarker';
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
 * Hides shops and other places on Google Maps (Android), as `showsPointsOfInterests={false}` does
 * on Apple Maps, so the store and drop-off markers stand out.
 */
export const mapStyle = Platform.OS === 'android' ? [{ featureType: 'poi', stylers: [{ visibility: 'off' }] }] : undefined;

/** How far a marker reaches from its point, in points, including a small margin. */
type Reach = { up: number; down: number; left: number; right: number };

const PIN_SIZE = 34;
const MARGIN = 8;
const PIN_REACH: Reach = { up: PIN_SIZE * 1.2 + MARGIN, down: MARGIN, left: PIN_SIZE / 2 + MARGIN, right: PIN_SIZE / 2 + MARGIN };
const STORE_REACH: Reach = { up: 18 + MARGIN, down: 18 + MARGIN, left: 18 + MARGIN, right: 18 + MARGIN };

/**
 * Fits markers on one axis of a map `length` points long: the smallest span that keeps every
 * marker, including the part drawn beyond its point, inside the frame.
 */
function fitAxis(items: { at: number; before: number; after: number }[], length: number, minDelta: number) {
  let perPoint = minDelta / length;
  for (const a of items) {
    for (const b of items) {
      const room = length - a.after - b.before;
      if (room > 0) perPoint = Math.max(perPoint, (a.at - b.at) / room);
    }
  }
  const high = Math.max(...items.map((i) => i.at + i.after * perPoint));
  const low = Math.min(...items.map((i) => i.at - i.before * perPoint));
  return { center: (high + low) / 2, delta: length * perPoint };
}

/** Region of a `width` × `height` map that shows each point's marker whole. */
function fittedRegion(markers: { point: Point; reach: Reach }[], width: number, height: number, minDelta: number) {
  const lat = fitAxis(
    markers.map((m) => ({ at: m.point.latitude, before: m.reach.down, after: m.reach.up })),
    height,
    minDelta,
  );
  const lng = fitAxis(
    markers.map((m) => ({ at: m.point.longitude, before: m.reach.left, after: m.reach.right })),
    width,
    minDelta,
  );
  return { latitude: lat.center, longitude: lng.center, latitudeDelta: lat.delta, longitudeDelta: lng.delta };
}

/**
 * A small, non-interactive map with the drop-off pin and the store. The distance and the source are
 * always given as text next to it (UX.md Section 4.9).
 */
export function MapPreview({ dropoff, store, height = 132 }: { dropoff: Point; store?: Point | null; height?: number }) {
  const [width, setWidth] = useState(0);
  const markers = [{ point: dropoff, reach: PIN_REACH }, ...(store ? [{ point: store, reach: STORE_REACH }] : [])];
  const region = width > 0 ? fittedRegion(markers, width, height, 0.01) : null;

  return (
    <View
      style={[styles.frame, { height }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
    >
      {region ? (
        <MapView
          provider={mapProvider}
          style={StyleSheet.absoluteFill}
          initialRegion={region}
          region={region}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
          liteMode
          showsPointsOfInterests={false}
          customMapStyle={mapStyle}
          showsCompass={false}
        >
          {store ? (
            <MapMarker coordinate={store} anchor={{ x: 0.5, y: 0.5 }}>
              <StoreMarkerView />
            </MapMarker>
          ) : null}
          <MapMarker coordinate={dropoff} anchor={{ x: 0.5, y: 1 }}>
            <DropoffPinView size={PIN_SIZE} />
          </MapMarker>
        </MapView>
      ) : null}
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
