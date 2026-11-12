import { it, expect } from 'vitest';
import { readStyles } from './fixtures/styles';
it('keeps guestbook moderation styles out of public CSS while retaining them in the owner stylesheet', () => {
  const publicCss = readStyles('src/client/styles/app.css');
  const ownerCss = readStyles('src/client/styles/admin.css');
  expect(publicCss).not.toContain('.guest-admin');
  expect(ownerCss).toContain('.guest-admin button');
  expect(ownerCss.indexOf('.guest-admin button')).toBeLessThan(
    ownerCss.indexOf('.action-bar button'),
  );
});
