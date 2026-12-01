import { useRef, useState } from 'react';
import type { Meta, StoryObj } from 'storybook-react-rsbuild';
import { Button } from '../src/client/ui/Button';
import { Input } from '../src/client/ui/Input';
import { Modal, type ModalCloseReason } from '../src/client/ui/Modal';

function ModalExample({ direct = false }: { direct?: boolean }) {
  const [open, setOpen] = useState(direct);
  const [hasTrigger, setHasTrigger] = useState(!direct);
  const [backdrop, setBackdrop] = useState(false);
  const [closes, setCloses] = useState<ModalCloseReason[]>([]);
  const [backgroundActions, setBackgroundActions] = useState(0);
  const fallback = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const initial = useRef<HTMLInputElement>(null);

  function close(reason: ModalCloseReason) {
    setCloses((history) => [...history, reason]);
    setOpen(false);
  }

  return (
    <>
      <h2 ref={fallback} tabIndex={-1}>
        Draft actions
      </h2>
      <div className="story-actions">
        <Button onClick={() => setBackgroundActions((count) => count + 1)}>
          Background action
        </Button>
        <Button aria-pressed={backdrop} onClick={() => setBackdrop(!backdrop)}>
          Allow backdrop dismissal
        </Button>
        {hasTrigger && (
          <Button ref={trigger} variant="primary" onClick={() => setOpen(true)}>
            Open dialog
          </Button>
        )}
      </div>
      <output aria-label="Background action count">{backgroundActions}</output>
      <output aria-label="Close history">{closes.join(',')}</output>
      <Modal
        open={open}
        title="Review draft"
        closeLabel="Close review"
        closeOnBackdrop={backdrop}
        initialFocusRef={direct ? undefined : initial}
        returnFocusRef={trigger}
        fallbackFocusRef={fallback}
        onRequestClose={close}
      >
        <div className="story-stack">
          <Input label="Review note" ref={initial} />
          <div className="story-actions">
            <Button
              onClick={() => {
                setHasTrigger(false);
                close('close-button');
              }}
            >
              Remove trigger and close
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

const meta = {
  title: 'Shared controls/Modal',
  component: Modal,
  render: () => <ModalExample />,
} satisfies Meta;
export default meta;
type Story = StoryObj;

export const Public: Story = {};
export const Owner: Story = { parameters: { scope: 'owner' } };
export const PublicDirect: Story = { render: () => <ModalExample direct /> };
export const OwnerDirect: Story = { ...PublicDirect, parameters: { scope: 'owner' } };
