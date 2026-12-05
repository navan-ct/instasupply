export type SwitchProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  /** Read by screen readers, for example "Online". */
  accessibilityLabel: string;
  accessibilityHint?: string;
  /** Track colour when on. */
  tint?: string;
};
