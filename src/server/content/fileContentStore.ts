import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { defaultAboutContent } from '../../shared/defaultContent';
import type { AboutContent, BlogPost, FriendLink, LabTool, PhotoEntry } from '../../shared/types';
import { normalizeLabTools } from '../../shared/types';
import { comparePostsByDateDesc, parsePostMarkdown, serializePostMarkdown } from './markdown';
import { ContentStoreError, type ContentStore } from './store';
import { checkLabRevision } from './labRevision';
import { validateAbout, validateFriendLinks, validateLabTools, validatePhotos, validatePhotosForWrite, validatePost, validatePosts } from '../../shared/validation';

async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8')) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return fallback;
    }

    throw error;
  }
}

async function writeJson<T>(filePath: string, value: T): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

const labWrites = new Map<string, Promise<LabTool[]>>();

export class FileContentStore implements ContentStore {
  private readonly postsDir: string;
  private readonly dataDir: string;

  constructor(private readonly root: string) {
    this.postsDir = path.join(root, 'posts');
    this.dataDir = path.join(root, 'data');
  }

  async listPosts(): Promise<BlogPost[]> {
    await fs.mkdir(this.postsDir, { recursive: true });
    const entries = await fs.readdir(this.postsDir, { withFileTypes: true });
    const posts = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
        .map(async (entry) => {
          const postPath = `posts/${entry.name}`;
          return parsePostMarkdown(postPath, await fs.readFile(path.join(this.postsDir, entry.name), 'utf8'));
        }),
    );

    return validatePosts(posts, this.postsDir).sort(comparePostsByDateDesc);
  }

  async getPost(slug: string): Promise<BlogPost | undefined> {
    return (await this.listPosts()).find((post) => post.frontmatter.slug === slug);
  }

  async savePost(post: BlogPost): Promise<BlogPost> {
    validatePost(post, 'post', true);
    const conflict = (await this.listPosts()).find((item) => item.frontmatter.slug === post.frontmatter.slug && item.path !== post.path);
    if (conflict) throw new ContentStoreError(`Post slug already exists: ${post.frontmatter.slug}`, 'CONTENT_CONFLICT');
    const filename = `${post.frontmatter.date}-${post.frontmatter.slug}.md`;
    const postPath = `posts/${filename}`;
    const storedPost = { ...post, path: postPath };
    await fs.mkdir(this.postsDir, { recursive: true });
    await fs.writeFile(path.join(this.postsDir, filename), serializePostMarkdown(storedPost), 'utf8');
    return storedPost;
  }

  async updatePost(originalSlug: string, post: BlogPost): Promise<BlogPost> {
    validatePost(post, 'post', true);
    const original = await this.getPost(originalSlug);
    if (!original) throw new ContentStoreError(`Post not found: ${originalSlug}`, 'POST_NOT_FOUND');
    const targetName = `${post.frontmatter.date}-${post.frontmatter.slug}.md`;
    const targetPath = path.join(this.postsDir, targetName);
    const existing = (await this.listPosts()).find((item) => item.frontmatter.slug === post.frontmatter.slug && item.path !== original.path);
    if (existing) throw new ContentStoreError(`Post slug already exists: ${post.frontmatter.slug}`, 'CONTENT_CONFLICT');
    const storedPost = { ...post, path: `posts/${targetName}` };
    await fs.writeFile(targetPath, serializePostMarkdown(storedPost), { encoding: 'utf8', flag: targetPath === path.join(this.root, original.path) ? 'w' : 'wx' }).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'EEXIST') throw new ContentStoreError(`Post path already exists: ${targetName}`, 'CONTENT_CONFLICT');
      throw error;
    });
    if (storedPost.path !== original.path) {
      try {
        await fs.rm(path.join(this.root, original.path));
      } catch (error) {
        throw new ContentStoreError(`New post was written but old path cleanup failed: ${String(error)}`, 'CONTENT_MOVE_INCOMPLETE');
      }
    }
    return storedPost;
  }

  async deletePost(slug: string): Promise<void> {
    const post = await this.getPost(slug);
    if (!post) {
      return;
    }

    await fs.rm(path.join(this.root, post.path), { force: true });
  }

  async listPhotos(): Promise<PhotoEntry[]> {
    return validatePhotos(await readJson<unknown>(path.join(this.dataDir, 'photos.json'), []), path.join(this.dataDir, 'photos.json'));
  }

  async savePhotos(photos: PhotoEntry[]): Promise<PhotoEntry[]> {
    validatePhotosForWrite(photos);
    await writeJson(path.join(this.dataDir, 'photos.json'), photos);
    return photos;
  }

  async listLabTools(): Promise<LabTool[]> {
    const value = await readJson<unknown>(path.join(this.dataDir, 'lab.json'), []);
    const normalized = normalizeLabTools(value);
    if (!normalized) return validateLabTools(value, path.join(this.dataDir, 'lab.json'));
    return validateLabTools(normalized, path.join(this.dataDir, 'lab.json'));
  }

  async saveLabTools(tools: LabTool[], expectedRevision?: string): Promise<LabTool[]> {
    validateLabTools(tools);
    const file = path.resolve(this.dataDir, 'lab.json');
    const previous = labWrites.get(file);
    const write = (previous?.catch(() => {}) ?? Promise.resolve()).then(async () => {
      if (expectedRevision !== undefined) checkLabRevision(await this.listLabTools(), expectedRevision);
      const temporary = `${file}.${randomUUID()}.tmp`;
      try {
        await writeJson(temporary, tools);
        await fs.rename(temporary, file);
      } finally {
        await fs.rm(temporary, { force: true });
      }
      return tools;
    });
    labWrites.set(file, write);
    try {
      return await write;
    } finally {
      if (labWrites.get(file) === write) labWrites.delete(file);
    }
  }

  async listFriendLinks(): Promise<FriendLink[]> {
    const value = await readJson<unknown>(path.join(this.dataDir, 'friend-links.json'), []);
    return validateFriendLinks(value, path.join(this.dataDir, 'friend-links.json'));
  }

  async saveFriendLinks(links: FriendLink[]): Promise<FriendLink[]> {
    validateFriendLinks(links);
    await writeJson(path.join(this.dataDir, 'friend-links.json'), links);
    return links;
  }

  async getAbout(): Promise<AboutContent> {
    return validateAbout(await readJson<unknown>(path.join(this.dataDir, 'about.json'), defaultAboutContent), path.join(this.dataDir, 'about.json'));
  }

  async saveAbout(content: AboutContent): Promise<AboutContent> {
    validateAbout(content);
    await writeJson(path.join(this.dataDir, 'about.json'), content);
    return content;
  }
}
