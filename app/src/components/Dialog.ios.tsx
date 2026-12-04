import { Alert, Button, Host, Text } from '@expo/ui/swift-ui';
import { frame } from '@expo/ui/swift-ui/modifiers';
import { useRef } from 'react';
import { StyleSheet } from 'react-native';

import type { DialogProps } from './Dialog.types';

/** Native confirmation dialog (SwiftUI alert). */
export function Dialog({ visible, title, message, actions, onDismiss }: DialogProps) {
  // SwiftUI reports the alert closing after any button too; only a close without a button
  // counts as a dismissal.
  const acted = useRef(false);

  return (
    <Host style={styles.host} pointerEvents="none">
      <Alert
        title={title}
        isPresented={visible}
        onIsPresentedChange={(presented) => {
          if (presented) {
            acted.current = false;
          } else if (!acted.current) {
            onDismiss();
          }
        }}
      >
        <Alert.Trigger>
          <Text modifiers={[frame({ width: 1, height: 1 })]}>{' '}</Text>
        </Alert.Trigger>
        <Alert.Actions>
          {actions.map((action) => (
            <Button
              key={action.label}
              label={action.label}
              role={action.role ?? 'default'}
              onPress={() => {
                acted.current = true;
                action.onPress();
              }}
            />
          ))}
        </Alert.Actions>
        {message ? (
          <Alert.Message>
            <Text>{message}</Text>
          </Alert.Message>
        ) : null}
      </Alert>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
});
