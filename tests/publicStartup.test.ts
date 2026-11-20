import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as archive from '../src/client/public/archive';
import { PublicShell } from '../src/client/public/layout/PublicShell';
import { BlogList } from '../src/client/public/pages/BlogList';
import { data } from '../src/client/public/siteData';
import { buildDiscovery, buildEditorialHome } from '../src/shared/discovery';

const originalPosts = data.posts;
const originalHome = data.home;
const navigate = () => undefined;

beforeEach(() => {
  data.posts = buildDiscovery(
    ['Security', 'security'].map((tag, index) => ({
      path: `posts/${index}.md`,
      frontmatter: {
        title: `Post ${index}`,
        slug: `post-${index}`,
        date: '2026-07-28',
        tags: [tag],
        published: true,
      },
      body: 'Example text',
    })),
  ).summaries;
  data.home = buildEditorialHome(data.posts, [], []);
});

afterEach(() => {
  data.posts = originalPosts;
  data.home = originalHome;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('counts case-sensitive tags on the archive rail only where the rail is shown', () => {
  const counts = vi.spyOn(archive, 'getTagCounts');
  const render = (path: string) =>
    renderToStaticMarkup(createElement(PublicShell, { path, navigate, children: null }));

  expect(render('/')).not.toContain('Archive profile');
  expect(render('/blog/post-0')).not.toContain('Archive profile');
  expect(counts).not.toHaveBeenCalled();
  expect(data.home.stats.tags).toBe(1);
  expect(render('/blog')).toContain('<dt>标签</dt><dd>2</dd>');
});

it('defers counting and ordering filter tags until the archive displays its filters', () => {
  const counts = vi.spyOn(archive, 'getTagCounts');
  const render = (search: string) => {
    vi.stubGlobal('window', { location: { search } });
    return renderToStaticMarkup(createElement(BlogList, { navigate }));
  };

  expect(render('')).not.toContain('id="archive-filter-panel"');
  expect(counts).not.toHaveBeenCalled();
  const filtered = render('?tag=Security');
  expect(counts).toHaveBeenCalledTimes(1);
  expect(filtered).toContain('<button aria-pressed="true" class="active">Security<span>1</span>');
  expect(filtered).toContain('security<span>1</span>');
  expect(filtered).toContain('Post 0');
  expect(filtered).not.toContain('Post 1');
});
