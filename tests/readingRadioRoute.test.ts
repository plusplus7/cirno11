import { expect, it } from 'vitest';
import {
  classifyPublicRoute,
  titleForPath,
  shouldShowArchiveRail,
} from '../src/client/publicRouting';
import type { SiteData } from '../src/shared/types';
it('recognises radio before generic lab pages and omits ordinary archive rail', () => {
  const data = { posts: [], labTools: [] } as unknown as SiteData;
  expect(classifyPublicRoute('/lab/reading-radio', data)).toBe('reading-radio');
  expect(titleForPath('/lab/reading-radio', [])).toContain('沿途阅读电台');
  expect(shouldShowArchiveRail('/lab/reading-radio')).toBe(false);
});
