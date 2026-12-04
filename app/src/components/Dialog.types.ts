export type DialogAction = {
  label: string;
  onPress: () => void;
  /** `cancel` marks the safe option. `destructive` marks an action that cannot be undone. */
  role?: 'default' | 'cancel' | 'destructive';
};

export type DialogProps = {
  visible: boolean;
  title: string;
  message?: string;
  actions: DialogAction[];
  /**
   * Called when the dialog is closed without choosing an action (back button, tap outside).
   * It should take the safe option (UX.md Section 4.5).
   */
  onDismiss: () => void;
};
