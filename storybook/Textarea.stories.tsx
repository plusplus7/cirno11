import type { Meta, StoryObj } from 'storybook-react-rsbuild';
import { Textarea } from '../src/client/ui/Input';
import { FieldExample } from './FieldExample';

const meta = {
  title: 'Shared controls/Textarea',
  component: Textarea,
  render: () => <FieldExample multiline />,
} satisfies Meta;
export default meta;
type Story = StoryObj;

export const Public: Story = {};
export const Owner: Story = { parameters: { scope: 'owner' } };
