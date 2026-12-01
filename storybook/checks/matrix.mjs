export const widths = [1440, 390, 320];
export const stories = [
  {
    id: 'shared-controls-button--public',
    scope: 'public',
    kind: 'button',
    states: ['default', 'busy'],
  },
  {
    id: 'shared-controls-button--owner',
    scope: 'owner',
    kind: 'button',
    states: ['default', 'busy'],
  },
  {
    id: 'shared-controls-input--public',
    scope: 'public',
    kind: 'input',
    states: ['default', 'invalid', 'corrected'],
  },
  {
    id: 'shared-controls-input--owner',
    scope: 'owner',
    kind: 'input',
    states: ['default', 'invalid', 'corrected'],
  },
  {
    id: 'shared-controls-textarea--public',
    scope: 'public',
    kind: 'textarea',
    states: ['default', 'invalid', 'corrected'],
  },
  {
    id: 'shared-controls-textarea--owner',
    scope: 'owner',
    kind: 'textarea',
    states: ['default', 'invalid', 'corrected'],
  },
  {
    id: 'shared-controls-modal--public',
    scope: 'public',
    kind: 'modal',
    states: ['default', 'open'],
  },
  {
    id: 'shared-controls-modal--owner',
    scope: 'owner',
    kind: 'modal',
    states: ['default', 'open'],
  },
  {
    id: 'shared-controls-modal--public-direct',
    scope: 'public',
    kind: 'direct',
    states: ['open', 'closed'],
  },
  {
    id: 'shared-controls-modal--owner-direct',
    scope: 'owner',
    kind: 'direct',
    states: ['open', 'closed'],
  },
  { id: 'owner-controls-textfield--owner', scope: 'owner', kind: 'textField', states: ['default'] },
];

export const caseTitle = (story, width) => `${story.id} at ${width}px`;
