import { useEffect } from 'react';
import { Alert } from 'react-native';

import type { DialogProps } from './Dialog.types';

/** Fallback for platforms without an Expo UI dialog. */
export function Dialog({ visible, title, message, actions, onDismiss }: DialogProps) {
  useEffect(() => {
    if (!visible) return;
    Alert.alert(
      title,
      message,
      actions.map((a) => ({ text: a.label, onPress: a.onPress, style: a.role ?? 'default' })),
      { cancelable: true, onDismiss },
    );
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
