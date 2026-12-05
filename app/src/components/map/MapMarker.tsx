import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Marker, type MapMarkerProps } from 'react-native-maps';

/** Long enough for the marker's SVG content to draw before Android takes its snapshot. */
const ANDROID_DRAW_MS = 800;

/**
 * A map marker with custom content that is drawn once and then kept still, so the map doesn't
 * redraw it on every frame. Android turns the content into an image, and SVG content draws a
 * moment after the marker appears, so Android keeps redrawing it briefly before it stops.
 * To change the content, give the marker a new `key`.
 */
export function MapMarker({ children, ...props }: Omit<MapMarkerProps, 'tracksViewChanges'>) {
  const [tracking, setTracking] = useState(Platform.OS === 'android');

  useEffect(() => {
    if (!tracking) return;
    const timer = setTimeout(() => setTracking(false), ANDROID_DRAW_MS);
    return () => clearTimeout(timer);
  }, [tracking]);

  return (
    <Marker {...props} tracksViewChanges={tracking}>
      {children}
    </Marker>
  );
}
