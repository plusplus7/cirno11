import type { ComponentPropsWithRef } from 'react';
import './Button.css';

export type ButtonProps = ComponentPropsWithRef<'button'> &
  (
    | { variant?: 'base' | 'primary' | 'secondary' | 'destructive' }
    | { variant: 'icon'; 'aria-label': string }
  ) &
  ({ pending?: false; pendingLabel?: string } | { pending: boolean; pendingLabel: string });

export function Button({
  className,
  variant = 'base',
  type = 'button',
  disabled,
  pending,
  pendingLabel,
  children,
  'aria-label': label,
  'aria-labelledby': labelledBy,
  'aria-busy': busy,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={className ? `ui-button ${className}` : 'ui-button'}
      data-variant={variant}
      disabled={disabled || pending}
      aria-busy={pending || busy}
      aria-label={pending ? undefined : label}
      aria-labelledby={pending ? undefined : labelledBy}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
