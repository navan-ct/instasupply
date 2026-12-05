import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { subscribeToConnectivity } from '@/lib/connectivity';

/**
 * Calls `onCatchUp` when the app returns to the foreground and when the connection comes back, so
 * no change is missed while the app was away (UX.md Section 4.4).
 */
export function useCatchUp(onCatchUp: () => void, enabled = true) {
  const callback = useRef(onCatchUp);
  useEffect(() => {
    callback.current = onCatchUp;
  });

  useEffect(() => {
    if (!enabled) return;
    const unsubscribe = subscribeToConnectivity((offline) => {
      if (!offline) callback.current();
    });
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') callback.current();
    });
    return () => {
      unsubscribe();
      appState.remove();
    };
  }, [enabled]);
}
