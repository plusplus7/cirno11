import { expect, it } from 'vitest';
import { injectRouteDocument } from '../src/shared/routeDocuments';
const hero = {
  src: '/generated/images/home-entry-123456abcd.jpg',
  width: 1672,
  height: 941,
  sizes: '(max-width: 980px) 100vw, 40vw',
  sources: [
    {
      format: 'avif' as const,
      srcSet:
        '/generated/images/home-entry-123456abcd-480.avif 480w, /generated/images/home-entry-123456abcd-960.avif 960w',
    },
  ],
};
it('discovers the matching responsive home hero in initial route HTML only', () => {
  const shell = '<html><head></head><body><div id="root"></div></body></html>';
  const options = {
    title: 'Home',
    description: 'Home',
    canonical: 'https://example.com/',
    route: '/',
    baseUrl: 'https://example.com',
    heroImage: hero,
  };
  const home = injectRouteDocument(shell, options);
  expect(home).toContain('rel="preload"');
  expect(home).toContain('as="image"');
  expect(home).toContain('type="image/avif"');
  expect(home).toContain('imagesrcset="' + hero.sources[0].srcSet + '"');
  expect(home).toContain('imagesizes="' + hero.sizes + '"');
  expect(home).toContain('fetchpriority="high"');
  expect(injectRouteDocument(shell, { ...options, route: '/blog' })).not.toContain('rel="preload"');
  expect(injectRouteDocument(shell, { ...options, route: '/lab/carriage' })).not.toContain(
    'home-entry',
  );
});
