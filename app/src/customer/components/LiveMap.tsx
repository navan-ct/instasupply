import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { DriverMarkerView, DropoffPinView, Icon, StoreMarkerView, Text, mapProvider, regionFor } from '@/components';
import { colors, radius, spacing } from '@/theme';
import type { DriverLocation } from '../useDriverLocation';

type Point = { latitude: number; longitude: number };

type LiveMapProps = {
  store: Point;
  dropoff: Point;
  driver: DriverLocation | null;
  stale: boolean;
  driverName: string;
};

const EDGE_PADDING = { top: 56, right: 48, bottom: 48, left: 48 };

/**
 * Live map while the order is on the way (UX.md C6). The view fits the driver, the store and the
 * drop-off point. If the customer moves the map, it stops following and "Recenter" appears.
 */
export function LiveMap({ store, dropoff, driver, stale, driverName }: LiveMapProps) {
  const mapRef = useRef<MapView>(null);
  const [following, setFollowing] = useState(true);
  const [ready, setReady] = useState(false);

  const fit = (animated: boolean) => {
    const points = driver ? [store, dropoff, driver] : [store, dropoff];
    mapRef.current?.fitToCoordinates(points, { edgePadding: EDGE_PADDING, animated });
  };

  useEffect(() => {
    if (ready && following) fit(true);
  }, [ready, following, driver?.latitude, driver?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={styles.frame}>
      <MapView
        ref={mapRef}
        provider={mapProvider}
        style={StyleSheet.absoluteFill}
        initialRegion={regionFor(driver ? [store, dropoff, driver] : [store, dropoff])}
        onMapReady={() => setReady(true)}
        onTouchStart={() => setFollowing(false)}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        showsPointsOfInterests={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Marker coordinate={store} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
          <StoreMarkerView />
        </Marker>
        <Marker coordinate={dropoff} anchor={{ x: 0.5, y: 1 }} tracksViewChanges={false}>
          <DropoffPinView size={36} />
        </Marker>
        {driver ? (
          <Marker
            key={stale ? 'stale' : 'live'}
            coordinate={{ latitude: driver.latitude, longitude: driver.longitude }}
            anchor={{ x: 0.5, y: 0.5 }}
            title={driverName}
            tracksViewChanges={false}
          >
            <DriverMarkerView stale={stale} />
          </Marker>
        ) : null}
      </MapView>
      {!following ? (
        <Pressable
          onPress={() => setFollowing(true)}
          accessibilityRole="button"
          accessibilityLabel="Recenter map"
          style={({ pressed }) => [styles.recenter, pressed && styles.recenterPressed]}
        >
          <Icon name="locate" size={16} />
          <Text variant="smallStrong">Recenter</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    height: 280,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  recenter: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  recenterPressed: {
    backgroundColor: colors.surface,
  },
});
