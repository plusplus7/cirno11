import { useState } from 'react';
import { Button } from '../src/client/ui/Button';
import { Input, Textarea } from '../src/client/ui/Input';

export function FieldExample({ multiline = false }: { multiline?: boolean }) {
  const Control = multiline ? Textarea : Input;
  const label = multiline ? 'Notes' : 'Name';
  const [value, setValue] = useState('');
  const [submitted, setSubmitted] = useState(false);
  return (
    <form
      className="story-stack"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
      }}
    >
      <div id="field-context">Visible on the archive.</div>
      <Control
        label={label}
        name={multiline ? 'notes' : 'name'}
        required
        aria-describedby="field-context"
        help="Use at least two characters."
        error={submitted && value.trim().length < 2 ? `${label} needs two characters.` : undefined}
        value={value}
        onChange={(event) => setValue(event.currentTarget.value)}
      />
      <Control
        id="second-field"
        label={`Secondary ${label.toLowerCase()}`}
        defaultValue="Independent value"
      />
      <Control label="Read-only field" readOnly defaultValue="Read-only value" />
      <Control label="Disabled field" disabled defaultValue="Unavailable" />
      <div className="story-actions">
        <Button type="submit" variant="primary">
          Validate
        </Button>
      </div>
    </form>
  );
}
