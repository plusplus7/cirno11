import type { Meta, StoryObj } from 'storybook-react-rsbuild';
import { Input } from '../src/client/ui/Input';
import { FieldExample } from './FieldExample';

const meta = {
  title: 'Shared controls/Input',
  component: Input,
  render: () => <FieldExample />,
} satisfies Meta;
export default meta;
type Story = StoryObj;

export const Public: Story = {};
export const Owner: Story = { parameters: { scope: 'owner' } };
