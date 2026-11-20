import https from 'node:https';
import type { AppConfig } from '../config/env';
import { defaultAboutContent } from '../../shared/defaultContent';
import type { AboutContent, BlogPost, FriendLink, LabTool, PhotoEntry } from '../../shared/types';
import { normalizeLabTools } from '../../shared/types';
import { validateAbout, validateFriendLinks, validateLabTools, validatePhotos, validatePhotosForWrite, validatePost, validatePosts } from '../../shared/validation';
import { comparePostsByDateDesc, parsePostMarkdown, serializePostMarkdown } from './markdown';
import { ContentStoreError, type ContentStore } from './store';
import { checkLabRevision } from './labRevision';

interface GitHubContentResponse {
  name: string;
  path: string;
  type: 'file' | 'dir';
  sha: string;
  content?: string;
  encoding?: string;
}

interface HttpJsonResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

interface CachedPosts {
  posts: BlogPost[];
  expiresAt: number;
}

const githubReadConcurrency = 5;
const githubPostsCacheTtlMs = 60 * 1000;
const githubReadMaxAttempts = 3;
const githubReadRetryBaseDelayMs = 200;
const githubTransientStatuses = new Set([408, 429, 500, 502, 503, 504]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function mapWithConcurrency<T, U>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<U>,
): Promise<U[]> {
  const results = new Array<U>(items.length);
  let nextIndex = 0;

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(items[index]);
    }
  });

  await Promise.all(workers);
  return results;
}

function normalizeHeaders(headers: HeadersInit | undefined): Record<string, string> {
  if (!headers) {
    return {};
  }

  if (headers instanceof Headers) {
    return Object.fromEntries(headers.entries());
  }

  if (Array.isArray(headers)) {
    return Object.fromEntries(headers);
  }

  return headers;
}

async function requestJson(url: string, init: RequestInit): Promise<HttpJsonResponse> {
  if (typeof fetch === 'function') {
    return fetch(url, init);
  }

  return new Promise<HttpJsonResponse>((resolve, reject) => {
    const body = typeof init.body === 'string' ? init.body : undefined;
    const request = https.request(url, {
      method: init.method ?? 'GET',
      headers: {
        ...normalizeHeaders(init.headers),
        ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}),
      },
    }, (response) => {
      const chunks: Buffer[] = [];

      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({
          ok: Boolean(response.statusCode && response.statusCode >= 200 && response.statusCode < 300),
          status: response.statusCode ?? 0,
          async json() {
            return text ? JSON.parse(text) : undefined;
          },
        });
      });
    });

    request.on('error', reject);

    if (body) {
      request.write(body);
    }

    request.end();
  });
}

export class GitHubContentStore implements ContentStore {
  private readonly apiBase: string;
  private cachedPosts?: CachedPosts;
  private postsRefresh?: Promise<BlogPost[]>;

  constructor(private readonly config: AppConfig) {
    if (!config.githubOwner || !config.githubRepo || !config.githubToken) {
      throw new ContentStoreError('GitHub content store requires GITHUB_OWNER, GITHUB_REPO, and GITHUB_TOKEN');
    }

    this.apiBase = `https://api.github.com/repos/${config.githubOwner}/${config.githubRepo}`;
  }

  async listPosts(): Promise<BlogPost[]> {
    const cached = this.cachedPosts;
    if (cached && cached.expiresAt > Date.now()) {
      return cached.posts;
    }

    try {
      const posts = await this.refreshPosts();
      this.cachedPosts = {
        posts,
        expiresAt: Date.now() + githubPostsCacheTtlMs,
      };
      return posts;
    } catch (error) {
      if (this.cachedPosts) {
        return this.cachedPosts.posts;
      }

      throw error;
    }
  }

  private async refreshPosts(): Promise<BlogPost[]> {
    this.postsRefresh ??= this.loadPosts().finally(() => {
      this.postsRefresh = undefined;
    });

    return this.postsRefresh;
  }

  private async loadPosts(): Promise<BlogPost[]> {
    const files = await this.listPostFiles();
    const postFiles = files.filter((file) => file.type === 'file' && file.name.endsWith('.md'));
    const posts = await mapWithConcurrency(
      postFiles,
      githubReadConcurrency,
      async (file) => ({ ...parsePostMarkdown(file.path, await this.readFile(file.path)), revision: file.sha }),
    );

    return validatePosts(posts, 'github:posts').sort(comparePostsByDateDesc);
  }

  async getPost(slug: string): Promise<BlogPost | undefined> {
    return (await this.listPosts()).find((post) => post.frontmatter.slug === slug);
  }

  async savePost(post: BlogPost): Promise<BlogPost> {
    validatePost(post, 'post', true);
    const conflict = (await this.listPosts()).find((item) => item.frontmatter.slug === post.frontmatter.slug && item.path !== post.path);
    if (conflict) throw new ContentStoreError(`Post slug already exists: ${post.frontmatter.slug}`, 'CONTENT_CONFLICT');
    const path = `posts/${post.frontmatter.date}-${post.frontmatter.slug}.md`;
    const storedPost = { ...post, path };
    await this.writeFile(path, serializePostMarkdown(storedPost), `Save post: ${post.frontmatter.title}`);
    this.clearPostsCache();
    return storedPost;
  }

  async updatePost(originalSlug: string, post: BlogPost): Promise<BlogPost> {
    validatePost(post, 'post', true);
    const original = await this.getPost(originalSlug);
    if (!original) throw new ContentStoreError(`Post not found: ${originalSlug}`, 'POST_NOT_FOUND');
    if (post.revision && original.revision && post.revision !== original.revision) {
      throw new ContentStoreError('Post changed in GitHub after it was loaded', 'CONTENT_CONFLICT');
    }
    const targetPath = `posts/${post.frontmatter.date}-${post.frontmatter.slug}.md`;
    const conflict = (await this.listPosts()).find((item) => item.frontmatter.slug === post.frontmatter.slug && item.path !== original.path);
    if (conflict) throw new ContentStoreError(`Post slug already exists: ${post.frontmatter.slug}`, 'CONTENT_CONFLICT');
    const stored = { ...post, path: targetPath };
    await this.writeFile(targetPath, serializePostMarkdown(stored), `Update post: ${post.frontmatter.title}`, targetPath === original.path ? original.revision : undefined);
    if (targetPath !== original.path) {
      try {
        await this.deletePath(original.path, original.frontmatter.title, original.revision);
      } catch (error) {
        throw new ContentStoreError(`New post was written but old path cleanup failed: ${String(error)}`, 'CONTENT_MOVE_INCOMPLETE');
      }
    }
    this.clearPostsCache();
    return stored;
  }

  async deletePost(slug: string): Promise<void> {
    const post = await this.getPost(slug);
    if (!post) {
      return;
    }

    await this.deletePath(post.path, post.frontmatter.title, post.revision);
    this.clearPostsCache();
  }

  private async deletePath(postPath: string, title: string, revision?: string): Promise<void> {
    const existing = revision ? { sha: revision } : await this.getContent(postPath);
    await this.request(`/contents/${postPath}`, {
      method: 'DELETE',
      body: JSON.stringify({
        message: `Delete post: ${title}`,
        sha: existing.sha,
        branch: this.config.githubBranch,
      }),
    });
  }

  async listPhotos(): Promise<PhotoEntry[]> {
    return validatePhotos(await this.readJson<unknown>('data/photos.json', []), 'github:data/photos.json');
  }

  async savePhotos(photos: PhotoEntry[]): Promise<PhotoEntry[]> {
    validatePhotosForWrite(photos);
    await this.writeJson('data/photos.json', photos, 'Update photography metadata');
    return photos;
  }

  async listLabTools(): Promise<LabTool[]> {
    const value = await this.readJson<unknown>('data/lab.json', []);
    return this.validateLabCatalog(value);
  }

  private validateLabCatalog(value: unknown): LabTool[] {
    const normalized = normalizeLabTools(value);
    if (!normalized) return validateLabTools(value, 'github:data/lab.json');
    return validateLabTools(normalized, 'github:data/lab.json');
  }

  async saveLabTools(tools: LabTool[], expectedRevision?: string): Promise<LabTool[]> {
    validateLabTools(tools);
    const filename = 'data/lab.json';
    const file = await this.getOptionalContent(filename);
    if (expectedRevision !== undefined) {
      const current = file ? JSON.parse(Buffer.from(file.content ?? '', 'base64').toString('utf8')) : [];
      checkLabRevision(this.validateLabCatalog(current), expectedRevision);
    }
    await this.putFile(filename, `${JSON.stringify(tools, null, 2)}\n`, 'Update lab metadata', file?.sha);
    return tools;
  }

  async listFriendLinks(): Promise<FriendLink[]> {
    const value = await this.readJson<unknown>('data/friend-links.json', []);
    return validateFriendLinks(value, 'github:data/friend-links.json');
  }

  async saveFriendLinks(links: FriendLink[]): Promise<FriendLink[]> {
    validateFriendLinks(links);
    await this.writeJson('data/friend-links.json', links, 'Update friend link metadata');
    return links;
  }

  async getAbout(): Promise<AboutContent> {
    return validateAbout(await this.readJson<unknown>('data/about.json', defaultAboutContent), 'github:data/about.json');
  }

  async saveAbout(content: AboutContent): Promise<AboutContent> {
    validateAbout(content);
    await this.writeJson('data/about.json', content, 'Update about profile');
    return content;
  }

  private async readJson<T>(path: string, fallback: T): Promise<T> {
    try {
      return JSON.parse(await this.readFile(path)) as T;
    } catch (error) {
      if (error instanceof ContentStoreError && error.code === 'GITHUB_NOT_FOUND') {
        return fallback;
      }

      throw error;
    }
  }

  private async listPostFiles(): Promise<GitHubContentResponse[]> {
    const postsDir = await this.request<GitHubContentResponse[]>('/contents/posts').catch((error: unknown) => {
      if (error instanceof ContentStoreError && error.code === 'GITHUB_NOT_FOUND') {
        return undefined;
      }

      throw error;
    });

    if (postsDir) {
      return postsDir;
    }

    const root = await this.request<GitHubContentResponse[]>('/contents');
    return root.filter((file) => file.type === 'file' && file.name.endsWith('.md'));
  }

  private async writeJson(path: string, value: unknown, message: string): Promise<void> {
    await this.writeFile(path, `${JSON.stringify(value, null, 2)}\n`, message);
  }

  private async readFile(path: string): Promise<string> {
    const file = await this.getContent(path);
    if (!file.content) {
      return '';
    }

    return Buffer.from(file.content, 'base64').toString('utf8');
  }

  private async writeFile(path: string, content: string, message: string, expectedSha?: string): Promise<void> {
    const existing = await this.getOptionalContent(path);
    await this.putFile(path, content, message, expectedSha ?? existing?.sha);
  }

  private async getOptionalContent(path: string): Promise<GitHubContentResponse | undefined> {
    return this.getContent(path).catch((error: unknown) => {
      if (error instanceof ContentStoreError && error.code === 'GITHUB_NOT_FOUND') {
        return undefined;
      }

      throw error;
    });
  }

  private async putFile(path: string, content: string, message: string, sha: string | undefined): Promise<void> {
    await this.request(`/contents/${path}`, {
      method: 'PUT',
      body: JSON.stringify({
        message,
        content: Buffer.from(content, 'utf8').toString('base64'),
        branch: this.config.githubBranch,
        sha,
      }),
    });
  }

  private async getContent(path: string): Promise<GitHubContentResponse> {
    return this.request<GitHubContentResponse>(`/contents/${path}`);
  }

  private clearPostsCache(): void {
    this.cachedPosts = undefined;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const method = (init.method ?? 'GET').toUpperCase();
    const attempts = method === 'GET' ? githubReadMaxAttempts : 1;
    let lastResponse: HttpJsonResponse | undefined;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const response = await requestJson(`${this.apiBase}${path}?ref=${this.config.githubBranch}`, {
        ...init,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${this.config.githubToken}`,
          'Content-Type': 'application/json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...init.headers,
        },
      });

      if (response.ok) {
        return await response.json() as T;
      }

      lastResponse = response;
      if (method !== 'GET' || !githubTransientStatuses.has(response.status) || attempt === attempts) {
        break;
      }

      await sleep(githubReadRetryBaseDelayMs * attempt);
    }

    const status = lastResponse?.status ?? 0;
    const code = status === 404
      ? 'GITHUB_NOT_FOUND'
      : status === 409 || status === 422
        ? 'CONTENT_CONFLICT'
      : method === 'GET'
        ? 'GITHUB_READ_FAILED'
        : 'GITHUB_WRITE_FAILED';
    throw new ContentStoreError(`GitHub request failed with ${status}`, code);
  }
}
