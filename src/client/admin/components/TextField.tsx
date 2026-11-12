import type { ReactNode } from 'react';

export function TextField({
  label,
  value,
  onValueChange,
  placeholder,
  className,
  multiline = false,
}: {
  label: ReactNode;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  multiline?: boolean;
}) {
  const props = {
    value,
    placeholder,
    className,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onValueChange(event.target.value),
  };
  const Control = multiline ? 'textarea' : 'input';
  return (
    <label>
      <span>{label}</span>
      <Control {...props} />
    </label>
  );
}
