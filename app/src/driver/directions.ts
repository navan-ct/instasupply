import { Linking, Platform } from 'react-native';

type Point = { latitude: number; longitude: number };

/** Opens driving directions to a point in the device's maps app (UX.md D2). */
export async function openDirections(to: Point): Promise<boolean> {
  const destination = `${to.latitude},${to.longitude}`;
  const url =
    Platform.OS === 'ios'
      ? `https://maps.apple.com/?daddr=${destination}&dirflg=d`
      : `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`;
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
