import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import {
  validateArticlePayload,
  validateSiteData,
} from "../../src/shared/validation";
import type { SiteData } from "../../src/shared/types";

/** Stage already-published payloads without converting or re-rendering their HTML. */
export async function stagePublicSnapshot(
  source: string,
  output: string,
): Promise<SiteData> {
  const sourceRoot = path.resolve(source);
  const outputRoot = path.resolve(output);
  const contains = (parent: string, child: string) => {
    const relative = path.relative(parent, child);
    return (
      relative === "" ||
      (!relative.startsWith(`..${path.sep}`) &&
        relative !== ".." &&
        !path.isAbsolute(relative))
    );
  };
  if (contains(sourceRoot, outputRoot) || contains(outputRoot, sourceRoot))
    throw new Error("Snapshot source and output must not overlap");
  const manifestBytes = await fs.readFile(path.join(source, "manifest.json"));
  const manifest = validateSiteData(JSON.parse(manifestBytes.toString("utf8")));
  const articles = await Promise.all(
    manifest.posts.map(async (post) => {
      const name = `${encodeURIComponent(post.slug)}.json`;
      const bytes = await fs.readFile(path.join(source, "posts", name));
      const payload = validateArticlePayload(
        JSON.parse(bytes.toString("utf8")),
        `snapshot:${post.slug}`,
      );
      if (payload.slug !== post.slug)
        throw new Error(`Snapshot slug mismatch: ${post.slug}`);
      return { name, bytes };
    }),
  );
  // Validate everything before touching the preview. A missing/mismatched payload must not erase it.
  const temporary = `${path.resolve(output)}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.mkdir(path.join(temporary, "posts"), { recursive: true });
    await fs.writeFile(path.join(temporary, "manifest.json"), manifestBytes);
    await Promise.all(
      articles.map((article) =>
        fs.writeFile(
          path.join(temporary, "posts", article.name),
          article.bytes,
        ),
      ),
    );
    await fs.rm(output, { recursive: true, force: true });
    await fs.rename(temporary, output);
  } finally {
    await fs.rm(temporary, { recursive: true, force: true });
  }
  return manifest;
}
