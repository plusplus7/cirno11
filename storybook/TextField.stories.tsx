import { useState } from 'react';
import type { Meta, StoryObj } from 'storybook-react-rsbuild';
import { TextField } from './TextField.fixture';

function OwnerFields() {
  const [title, setTitle] = useState('Unpublished draft');
  const [summary, setSummary] = useState('Draft summary');
  return (
    <div className="story-stack">
      <p>TextField preview fixture</p>
      <TextField
        label="Post title"
        placeholder="Title"
        className="post-title"
        value={title}
        onValueChange={setTitle}
      />
      <TextField label="Post summary" multiline value={summary} onValueChange={setSummary} />
      <dl>
        <dt>Title value</dt>
        <dd>{title}</dd>
        <dt>Summary value</dt>
        <dd>{summary}</dd>
      </dl>
    </div>
  );
}

const meta = {
  title: 'Owner controls/TextField',
  component: TextField,
  render: () => <OwnerFields />,
} satisfies Meta;
export default meta;
type Story = StoryObj;

export const Owner: Story = { parameters: { scope: 'owner' } };
