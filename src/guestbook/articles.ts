import fs from "node:fs";
import path from "node:path";
import { articleKey } from "./validation";
export interface ArticleSource {
  title: string;
  href: string;
}
export class ArticleDirectory {
  private cached:
    | {
        release: string;
        signature: string;
        articles: Map<string, ArticleSource>;
      }
    | undefined;
  constructor(private current: string) {}
  snapshot(): Map<string, ArticleSource> | null {
    try {
      const release = fs.realpathSync(this.current),
        file = path.join(release, "data/manifest.json");
      const stat = fs.statSync(file);
      if (stat.size > 4 * 1024 * 1024) return null;
      const signature = [stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs].join(
        ":",
      );
      if (
        this.cached?.release === release &&
        this.cached.signature === signature
      )
        return fs.realpathSync(this.current) === release
          ? this.cached.articles
          : null;
      const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
      if (
        manifest.version !== 2 ||
        !Array.isArray(manifest.posts) ||
        manifest.posts.length > 20000
      )
        return null;
      const result = new Map<string, ArticleSource>();
      for (const p of manifest.posts) {
        const key = articleKey(p.slug);
        if (
          typeof p.title !== "string" ||
          !p.title ||
          p.title.length > 1000 ||
          result.has(key)
        )
          return null;
        result.set(key, {
          title: p.title,
          href: `/blog/${encodeURIComponent(key)}`,
        });
      }
      if (fs.realpathSync(this.current) !== release) return null;
      this.cached = { release, signature, articles: result };
      return result;
    } catch {
      return null;
    }
  }
}
