import { expect, it } from 'vitest';
import { shouldHandleLinkClick, shouldHandleInternalNavigation } from '../src/client/publicRouting';

it('consumes the actual event without confusing its DOM target with anchor attributes', () => {
  const event = {
    button: 0,
    defaultPrevented: false,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    target: { nodeName: 'SPAN' },
  };
  expect(shouldHandleLinkClick(event, '/blog', 'https://example.com', '', false)).toBe(true);
  expect(shouldHandleLinkClick(event, '/blog', 'https://example.com', '_blank', false)).toBe(false);
  expect(shouldHandleLinkClick(event, '/blog', 'https://example.com', '', true)).toBe(false);
  expect(
    shouldHandleLinkClick({ ...event, metaKey: true }, '/blog', 'https://example.com', '', false),
  ).toBe(false);
  expect(
    shouldHandleLinkClick(event, '/lab/mysterious_space/', 'https://example.com', '', false),
  ).toBe(false);
  expect(
    shouldHandleInternalNavigation({ ...event, target: '_blank' }, '/blog', 'https://example.com'),
  ).toBe(false);
});
