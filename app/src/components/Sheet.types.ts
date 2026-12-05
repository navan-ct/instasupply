export type SheetProps = {
  visible: boolean;
  /** Called when the user closes the sheet by swiping it down, tapping outside or pressing back. */
  onDismiss: () => void;
  children: React.ReactNode;
};
