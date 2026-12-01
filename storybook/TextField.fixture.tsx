import type { ReactNode } from 'react';
import { Input, Textarea } from '../src/client/ui/Input';

export function TextField({
  label,
  value,
  onValueChange,
  placeholder,
  className,
  multiline = false,
  error,
}: {
  label: ReactNode;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  multiline?: boolean;
  error?: string;
}) {
  const Control = multiline ? Textarea : Input;
  return (
    <Control
      label={label}
      error={error}
      value={value}
      placeholder={placeholder}
      className={className}
      onChange={(event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        onValueChange(event.target.value)
      }
    />
  );
}
