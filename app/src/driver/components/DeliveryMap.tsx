import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView from 'react-native-maps';

import { DropoffPinView, MapMarker, StoreMarkerView, mapProvider, mapStyle, regionFor } from '@/components';
import { colors, radius } from '@/theme';

type Point = { latitude: number; longitude: number };

const EDGE_PADDING = { top: 56, right: 48, bottom: 40, left: 48 };

/**
 * The store, the drop-off point and, when location access is granted, the driver's own position
 * (UX.md D2). Everything on the map is also given as text on the screen.
 */
export function DeliveryMap({ store, dropoff, showsUser }: { store: Point; dropoff: Point; showsUser: boolean }) {
  const mapRef = useRef<MapView>(null);
  return (
    <View style={styles.frame} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <MapView
        ref={mapRef}
        provider={mapProvider}
        style={StyleSheet.absoluteFill}
        initialRegion={regionFor([store, dropoff])}
        onMapReady={() => mapRef.current?.fitToCoordinates([store, dropoff], { edgePadding: EDGE_PADDING, animated: false })}
        showsUserLocation={showsUser}
        showsMyLocationButton={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        showsPointsOfInterests={false}
        customMapStyle={mapStyle}
      >
        <MapMarker coordinate={store} anchor={{ x: 0.5, y: 0.5 }}>
          <StoreMarkerView />
        </MapMarker>
        <MapMarker coordinate={dropoff} anchor={{ x: 0.5, y: 1 }}>
          <DropoffPinView size={36} />
        </MapMarker>
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    height: 220,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
});
