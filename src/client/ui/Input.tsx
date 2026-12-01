import { createElement, useId, type ComponentPropsWithRef, type ReactNode } from 'react';
import './Input.css';

type FieldContent = {
  label: ReactNode;
  help?: ReactNode;
  error?: string;
};

export type InputProps = FieldContent & Omit<ComponentPropsWithRef<'input'>, 'children'>;
export type TextareaProps = FieldContent & Omit<ComponentPropsWithRef<'textarea'>, 'children'>;

function Field({
  kind,
  props: {
    label,
    help,
    error,
    id,
    className,
    'aria-describedby': describedBy,
    'aria-invalid': invalid,
    ...props
  },
}: { kind: 'input'; props: InputProps } | { kind: 'textarea'; props: TextareaProps }) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const helpId = help != null && help !== false ? `${controlId}-help` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const description = [describedBy, helpId, errorId].filter(Boolean).join(' ');
  const control = {
    id: controlId,
    className: className ? `ui-input ${className}` : 'ui-input',
    'aria-describedby': description || undefined,
    'aria-invalid': errorId ? true : invalid,
  };

  return (
    <div className="ui-field">
      <label htmlFor={controlId}>
        <span>{label}</span>
      </label>
      {createElement(kind, { ...props, ...control })}
      {helpId && (
        <span className="ui-field-help" id={helpId}>
          {help}
        </span>
      )}
      {errorId && (
        <span className="ui-field-error" id={errorId}>
          {error}
        </span>
      )}
    </div>
  );
}

export function Input(props: InputProps) {
  return <Field kind="input" props={props} />;
}

export function Textarea(props: TextareaProps) {
  return <Field kind="textarea" props={props} />;
}
