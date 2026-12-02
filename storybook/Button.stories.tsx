import { useState } from 'react';
import type { Meta, StoryObj } from 'storybook-react-rsbuild';
import { Button } from '../src/client/ui/Button';

function ButtonExample() {
  const [actions, setActions] = useState(0);
  const [submits, setSubmits] = useState(0);
  const [saves, setSaves] = useState(0);
  const [pending, setPending] = useState(false);
  const [expanded, setExpanded] = useState(false);

  function activate() {
    setActions((count) => count + 1);
  }

  return (
    <form
      className="story-stack"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmits((count) => count + 1);
      }}
    >
      <div className="story-actions">
        <Button onClick={activate}>Run action</Button>
        <Button type="submit" variant="primary">
          Submit form
        </Button>
        <Button
          variant="icon"
          aria-label="Toggle filters"
          aria-pressed={expanded}
          aria-expanded={expanded}
          aria-controls="story-filters"
          onClick={() => setExpanded(!expanded)}
        >
          <span aria-hidden="true">+</span>
        </Button>
        <Button variant="destructive" onClick={activate}>
          Remove fixture
        </Button>
        <Button disabled onClick={activate}>
          Disabled action
        </Button>
      </div>
      <div id="story-filters" hidden={!expanded}>
        Filters
      </div>
      <div className="story-actions">
        <Button variant="secondary">
          ALongUnbrokenActionLabelThatNeedsToWrapAtNarrowViewportWidthsWithoutHorizontalOverflow
        </Button>
      </div>
      <div className="story-actions">
        <Button
          variant="primary"
          pending={pending}
          pendingLabel="Saving draft…"
          onClick={() => {
            setSaves((count) => count + 1);
            setPending(true);
          }}
        >
          Save draft
        </Button>
        {pending && (
          <Button variant="secondary" onClick={() => setPending(false)}>
            Finish save
          </Button>
        )}
      </div>
      <output aria-label="Action count">{actions}</output>
      <output aria-label="Submit count">{submits}</output>
      <output aria-label="Save count">{saves}</output>
      <div role="status">
        {pending ? 'Draft save in progress.' : saves > 0 ? 'Draft saved.' : ''}
      </div>
    </form>
  );
}

const meta = {
  title: 'Shared controls/Button',
  component: Button,
  render: () => <ButtonExample />,
} satisfies Meta;
export default meta;
type Story = StoryObj;

export const Public: Story = {};
export const Owner: Story = { parameters: { scope: 'owner' } };
