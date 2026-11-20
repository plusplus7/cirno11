import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import * as snapshot from '../scripts/lib/publicSnapshot';
import { injectRouteDocument } from '../src/shared/routeDocuments';
import type { PublicArticlePayload, SiteData } from '../src/shared/types';

describe('lossless public snapshot preview', () => {
  it('preserves exact article HTML, inline image references, captions and canonical page content', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'public-snapshot-'));
    try {
      const source = path.join(root, 'source'),
        output = path.join(root, 'output');
      await fs.mkdir(path.join(source, 'posts'), { recursive: true });
      const html =
        '<h2 id="trip">Trip</h2><figure><img src="https://images.example.com/a.jpg?x=1&amp;y=2" alt="Mountain"><figcaption>原始照片说明</figcaption></figure><p><a href="https://example.com/trip">原链接</a><img src="/media/second.webp" alt="Lake"></p>';
      const article: PublicArticlePayload = {
        title: 'Trip',
        slug: 'trip',
        date: '2026-01-01',
        tags: [],
        html,
        headings: [{ id: 'trip', text: 'Trip', level: 2 }],
        wordCount: 50,
        readingMinutes: 1,
        relatedSlugs: [],
      };
      const summary = {
        title: article.title,
        slug: article.slug,
        date: article.date,
        tags: [],
        excerpt: 'Trip',
        wordCount: 50,
        readingMinutes: 1,
        relatedSlugs: [],
      };
      const manifest: SiteData = {
        version: 2,
        posts: [summary],
        photos: [],
        labTools: [],
        friendLinks: [],
        about: { heading: 'A', intro: 'B', sections: [] },
        archives: [],
        home: {
          dateBasis: '2026-01-01',
          recentPostSlugs: ['trip'],
          photoIds: [],
          labToolIds: [],
          stats: { posts: 1, photos: 0, labTools: 0, tags: 0 },
        },
        generatedAt: '2026-01-01T00:00:00Z',
      };
      await fs.writeFile(path.join(source, 'manifest.json'), JSON.stringify(manifest));
      await fs.writeFile(path.join(source, 'posts/trip.json'), JSON.stringify(article));
      const staged = await snapshot.stagePublicSnapshot(source, output);
      expect(staged).toEqual(manifest);
      const saved = JSON.parse(await fs.readFile(path.join(output, 'posts/trip.json'), 'utf8'));
      expect(saved.html).toBe(html);
      expect(saved.html.match(/<img\b/g)).toHaveLength(2);
      const canonical = injectRouteDocument(
        '<html><head></head><body><div id="root"></div></body></html>',
        {
          title: 'Trip',
          description: 'Trip',
          canonical: 'https://example.com/blog/trip',
          route: '/blog/trip',
          baseUrl: 'https://example.com',
          post: summary,
          article: saved,
        },
      );
      expect(canonical).toContain(
        html.replace(
          '<img src="/media/second.webp"',
          '<img fetchpriority="low" src="/media/second.webp"',
        ),
      );
      expect(canonical.match(/<img\b/g)).toHaveLength(2);
      await expect(snapshot.stagePublicSnapshot(source, source)).rejects.toThrow(/overlap/);
      await expect(
        snapshot.stagePublicSnapshot(source, path.join(source, 'nested')),
      ).rejects.toThrow(/overlap/);
      await fs.writeFile(
        path.join(source, 'posts/trip.json'),
        JSON.stringify({ ...article, slug: 'different' }),
      );
      await expect(
        snapshot.stagePublicSnapshot(source, path.join(root, 'invalid')),
      ).rejects.toThrow(/slug/);
      expect(
        await fs
          .stat(path.join(root, 'invalid'))
          .then(() => true)
          .catch(() => false),
      ).toBe(false);
      await fs.writeFile(path.join(output, 'sentinel.txt'), 'existing preview');
      await expect(snapshot.stagePublicSnapshot(source, output)).rejects.toThrow(/slug/);
      expect(await fs.readFile(path.join(output, 'sentinel.txt'), 'utf8')).toBe('existing preview');
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});
