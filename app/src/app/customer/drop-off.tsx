import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Linking, StyleSheet, View } from 'react-native';
import MapView, { Circle, Marker, type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Banner,
  Button,
  DropoffPinView,
  Icon,
  Spinner,
  StoreMarkerView,
  Text,
  mapProvider,
  useToast,
} from '@/components';
import { useCart } from '@/customer/CartProvider';
import { useCatalog } from '@/customer/CatalogProvider';
import type { DropoffSource } from '@/customer/types';
import { formatKm, formatMoney } from '@/lib/format';
import { deliveryFeeCents, distanceKm, isInRange } from '@/lib/pricing';
import { colors, layout, radius, spacing } from '@/theme';

type LocationNotice =
  | { kind: 'finding' }
  | { kind: 'approximate' }
  | { kind: 'denied' }
  | { kind: 'unavailable' }
  | null;

const PIN_SIZE = 44;
const INITIAL_DELTA = 0.035;

/** C4. Drop-off point: choose where the order is delivered. There is no address search (UX.md C4). */
export default function DropoffScreen() {
  const cart = useCart();
  const { store } = useCatalog();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView>(null);

  const start = cart.dropoff ?? (store ? { latitude: store.latitude, longitude: store.longitude } : null);
  const [center, setCenter] = useState(start);
  const [source, setSource] = useState<DropoffSource>(cart.dropoff?.source ?? 'pin');
  const [mapReady, setMapReady] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [notice, setNotice] = useState<LocationNotice>(null);
  /** True while the map moves because of "Use my current location", not the customer. */
  const programmaticMove = useRef(false);

  // A map that has not drawn after a while is treated as failed (UX.md C4, "Map failed to load").
  useEffect(() => {
    if (mapReady || mapFailed) return;
    const timer = setTimeout(() => setMapFailed(true), 15_000);
    return () => clearTimeout(timer);
  }, [mapReady, mapFailed]);

  const km = store && center ? distanceKm(store, center) : null;
  const inRange = store && km !== null ? isInRange(store, km) : false;
  const fee = store && km !== null && inRange ? deliveryFeeCents(store, km) : null;
  const maxKm = store ? Number(store.max_distance_km) : 15;

  const initialRegion = useMemo<Region | undefined>(
    () => (start ? { ...start, latitudeDelta: INITIAL_DELTA, longitudeDelta: INITIAL_DELTA } : undefined),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const locateMe = async () => {
    setNotice({ kind: 'finding' });
    let permission = await Location.getForegroundPermissionsAsync();
    if (permission.status !== 'granted' && permission.canAskAgain) {
      permission = await Location.requestForegroundPermissionsAsync();
    }
    if (permission.status !== 'granted') {
      setNotice({ kind: 'denied' });
      return;
    }
    try {
      const position =
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null)) ??
        (await Location.getLastKnownPositionAsync());
      if (!position) throw new Error('No position');
      const point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      programmaticMove.current = true;
      setCenter(point);
      setSource('current');
      mapRef.current?.animateToRegion({ ...point, latitudeDelta: 0.012, longitudeDelta: 0.012 }, 450);
      const approximate =
        permission.ios?.accuracy === 'reduced' ||
        permission.android?.accuracy === 'coarse' ||
        (position.coords.accuracy ?? 0) > 500;
      setNotice(approximate ? { kind: 'approximate' } : null);
      AccessibilityInfo.announceForAccessibility('Pin moved to your current location.');
    } catch {
      setNotice({ kind: 'unavailable' });
    }
  };

  const confirm = () => {
    if (!center || !inRange) return;
    cart.setDropoff({ ...center, source });
    toast.show({ message: 'Drop-off point set' });
    router.back();
  };

  if (!store || !start) {
    return (
      <View style={styles.center}>
        <Spinner size="large" accessibilityLabel="Loading" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.mapArea}>
        {mapFailed ? (
          <View style={styles.mapFallback}>
            <Icon name="alert" size={24} color={colors.textSecondary} />
            <Text variant="bodyStrong">{"The map couldn't load."}</Text>
            <Text variant="small" color={colors.textSecondary} align="center">
              You can still use your current location.
            </Text>
            <Button label="Try again" variant="secondary" onPress={() => {
                setMapReady(false);
                setMapFailed(false);
              }}
              style={styles.retry} />
          </View>
        ) : (
          <>
            <MapView
              ref={mapRef}
              provider={mapProvider}
              style={StyleSheet.absoluteFill}
              initialRegion={initialRegion}
              onMapReady={() => setMapReady(true)}
              onTouchStart={() => {
                programmaticMove.current = false;
              }}
              onRegionChangeComplete={(region) => {
                setCenter({ latitude: region.latitude, longitude: region.longitude });
                if (!programmaticMove.current) setSource('pin');
              }}
              rotateEnabled={false}
              pitchEnabled={false}
              toolbarEnabled={false}
              // Keeps the map's legal notice clear of the panel's rounded top.
              legalLabelInsets={{ top: 0, left: spacing.sm, bottom: radius.lg + spacing.xs, right: 0 }}
              showsUserLocation={source === 'current'}
              showsPointsOfInterests={false}
              accessibilityLabel="Map. Move the map to place the drop-off pin."
            >
              <Circle
                center={{ latitude: store.latitude, longitude: store.longitude }}
                radius={maxKm * 1000}
                strokeColor="rgba(10,10,10,0.35)"
                strokeWidth={1.5}
                fillColor="rgba(10,10,10,0.035)"
              />
              <Marker
                coordinate={{ latitude: store.latitude, longitude: store.longitude }}
                anchor={{ x: 0.5, y: 0.5 }}
                title={store.name}
                tracksViewChanges={false}
              >
                <StoreMarkerView />
              </Marker>
            </MapView>
            {!mapReady ? (
              <View style={[StyleSheet.absoluteFill, styles.mapLoading]} pointerEvents="none">
                <Spinner accessibilityLabel="Loading map" />
              </View>
            ) : null}
            {/* The pin stays at the centre; its tip marks the drop-off point. */}
            <View pointerEvents="none" style={styles.pinWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={styles.pinShadow} />
              <View style={styles.pin}>
                <DropoffPinView size={PIN_SIZE} />
              </View>
            </View>
            <View pointerEvents="none" style={styles.hint}>
              <Text variant="caption" color={colors.text} align="center" style={styles.hintText}>
                Move the map to place the pin where the driver should deliver.
              </Text>
            </View>
          </>
        )}
      </View>

      <View style={[styles.panel, { paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.panelColumn}>
          <View style={styles.readout} accessible accessibilityLiveRegion="polite">
            {inRange && km !== null && fee !== null ? (
              <>
                <Text variant="heading">{formatKm(km)} from the store</Text>
                <Text variant="small" color={colors.textSecondary}>
                  Delivery fee {formatMoney(fee)}
                </Text>
              </>
            ) : (
              <>
                <Text variant="heading" color={colors.danger}>
                  {km !== null ? `${formatKm(km)} from the store` : 'Outside the delivery area'}
                </Text>
                <Text variant="small" color={colors.danger}>
                  We deliver within {maxKm} km.
                </Text>
              </>
            )}
          </View>

          {notice?.kind === 'approximate' ? (
            <Banner tone="warning" message="Your location is approximate. Check the pin and move it if needed." />
          ) : null}
          {notice?.kind === 'denied' ? (
            <Banner tone="info" message="Location access is off. Turn it on in Settings, or place the pin on the map.">
              <Button label="Open Settings" variant="text" onPress={() => void Linking.openSettings()} />
            </Banner>
          ) : null}
          {notice?.kind === 'unavailable' ? (
            <Banner tone="error" message="We couldn't find your location. Place the pin on the map instead." />
          ) : null}

          <Button
            label="Use my current location"
            loadingLabel="Finding your location…"
            variant="secondary"
            loading={notice?.kind === 'finding'}
            onPress={() => void locateMe()}
          />
          <Button label="Confirm drop-off point" disabled={!inRange} onPress={confirm} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  mapArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  mapLoading: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  mapFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: layout.gutter,
  },
  retry: {
    marginTop: spacing.sm,
    minWidth: 160,
  },
  pinWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Lifts the pin so its tip, not its middle, sits on the centre of the map.
  pin: {
    marginBottom: PIN_SIZE * 1.2,
  },
  pinShadow: {
    position: 'absolute',
    width: 14,
    height: 6,
    borderRadius: 7,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  hint: {
    position: 'absolute',
    top: spacing.md,
    left: layout.gutter,
    right: layout.gutter,
    alignItems: 'center',
  },
  hintText: {
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  panel: {
    paddingTop: spacing.lg,
    paddingHorizontal: layout.gutter,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    marginTop: -radius.lg,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },
  panelColumn: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    gap: spacing.sm,
  },
  readout: {
    gap: 2,
    marginBottom: spacing.xs,
  },
});
