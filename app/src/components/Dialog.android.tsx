import { AlertDialog, Host, Text, TextButton } from '@expo/ui/jetpack-compose';
import { StyleSheet } from 'react-native';

import { colors, fontFamily, lineHeightFor } from '@/theme';
import type { DialogProps } from './Dialog.types';

/** Native confirmation dialog (Compose AlertDialog), styled with the app's colours and font. */
export function Dialog({ visible, title, message, actions, onDismiss }: DialogProps) {
  if (!visible) return null;

  // Compose shows one confirm and one dismiss button. The safe (cancel) action goes on the left.
  const cancel = actions.find((a) => a.role === 'cancel');
  const confirm = actions.find((a) => a !== cancel) ?? cancel;

  return (
    <Host style={styles.host}>
      <AlertDialog
        onDismissRequest={onDismiss}
        colors={{
          containerColor: colors.background,
          titleContentColor: colors.text,
          textContentColor: colors.textSecondary,
        }}
        tonalElevation={0}
      >
        <AlertDialog.Title>
          <Text style={{ fontFamily: fontFamily.sans, fontWeight: '700', fontSize: 20, lineHeight: lineHeightFor(20, 26) }}>{title}</Text>
        </AlertDialog.Title>
        {message ? (
          <AlertDialog.Text>
            <Text style={{ fontFamily: fontFamily.sans, fontSize: 15, lineHeight: lineHeightFor(15, 22) }}>{message}</Text>
          </AlertDialog.Text>
        ) : null}
        {confirm ? (
          <AlertDialog.ConfirmButton>
            <TextButton
              onClick={confirm.onPress}
              colors={{ contentColor: confirm.role === 'destructive' ? colors.danger : colors.ink }}
            >
              <Text style={{ fontFamily: fontFamily.sans, fontWeight: '700', fontSize: 15 }}>{confirm.label}</Text>
            </TextButton>
          </AlertDialog.ConfirmButton>
        ) : null}
        {cancel && cancel !== confirm ? (
          <AlertDialog.DismissButton>
            <TextButton onClick={cancel.onPress} colors={{ contentColor: colors.textSecondary }}>
              <Text style={{ fontFamily: fontFamily.sans, fontWeight: '600', fontSize: 15 }}>{cancel.label}</Text>
            </TextButton>
          </AlertDialog.DismissButton>
        ) : null}
      </AlertDialog>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    width: 1,
    height: 1,
  },
});
