import type { ObservableState } from '@expo/ui';
import { useEffect, useLayoutEffect, useRef } from 'react';

const SYNC_INTERVAL_MS = 250;

/**
 * Keeps a React copy of an Expo UI text field's value in step with the native value.
 *
 * On iOS, SwiftUI merges rapid edits, so `onChangeText` can miss the last characters of fast
 * typing or of password-manager autofill. The native state always has the full text. While the
 * field is focused, and once when it loses focus, this hook reports any difference through
 * `onChange`, so buttons that depend on the text never get stuck.
 */
export function useNativeTextSync(
  state: ObservableState<string> | undefined,
  onChange: ((text: string) => void) | undefined,
  focused: boolean,
) {
  const last = useRef<string | null>(null);
  const onChangeRef = useRef(onChange);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    if (!state) return;
    const sync = () => {
      let current: string;
      try {
        current = state.get();
      } catch {
        return; // The native state was released during unmount.
      }
      if (current !== last.current) {
        last.current = current;
        onChangeRef.current?.(current);
      }
    };
    if (!focused) {
      sync();
      return;
    }
    const timer = setInterval(sync, SYNC_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [state, focused]);

  /** Call from `onChangeText`, so a value reported by the field is not reported twice. */
  return (text: string) => {
    last.current = text;
    onChangeRef.current?.(text);
  };
}
