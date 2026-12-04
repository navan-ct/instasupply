export type SpinnerProps = {
  color?: string;
  size?: 'small' | 'large';
  /** Set when the spinner is the only sign of progress, so screen readers announce it. */
  accessibilityLabel?: string;
};
