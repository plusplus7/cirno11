import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { AppConfig } from '../config/env';
import type { PublishJob, PublishOverview, ReleaseSummary, SiteData } from '../../shared/types';
import { validateSiteData } from '../../shared/validation';
import { prioritizePrerenderedArticleImages } from '../../shared/routeDocuments';

function timestamp(): string {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
}

async function copyDirectory(from: string, to: string): Promise<void> {
  await fs.mkdir(to, { recursive: true });
  await fs.cp(from, to, { recursive: true });
}

async function switchSymlink(target: string, linkPath: string): Promise<void> {
  const tmp = `${linkPath}.next`;
  await fs.rm(tmp, { force: true, recursive: true });
  await fs.symlink(target, tmp, 'dir');
  await fs.rename(tmp, linkPath);
}

interface PersistedPublishState {
  version: 1;
  job: PublishJob;
  activeReleaseId?: string;
  releases: ReleaseSummary[];
}

const initialState = (): PersistedPublishState => ({ version: 1, job: { id: 'initial', state: 'idle' }, releases: [] });
export type PublishBuildRunner = (onOutput: (chunk: string) => void | Promise<void>) => Promise<void>;

export class PublishService {
  private state = initialState();
  private persistence: Promise<void> = Promise.resolve();
  private running = false;
  private readonly stateDir: string;
  private readonly statePath: string;
  private readonly ready: Promise<void>;

  constructor(
    private readonly config: AppConfig,
    private readonly buildRunner: PublishBuildRunner = (onOutput) => runCommand('npm', ['run', 'build:static'], onOutput),
  ) {
    this.stateDir = path.join(config.releasesRoot, '.publish');
    this.statePath = path.join(this.stateDir, 'state.json');
    this.ready = this.restore();
  }

  current(): PublishJob {
    return this.state.job;
  }

  async overview(): Promise<PublishOverview> {
    await this.ready;
    return { job: this.state.job, activeReleaseId: this.state.activeReleaseId, releases: this.state.releases.map((release) => ({ ...release, active: release.id === this.state.activeReleaseId })) };
  }

  async start(): Promise<PublishJob> {
    await this.ready;
    if (this.running || this.state.job.state === 'pending') return this.state.job;
    this.state.job = { id: timestamp(), state: 'pending', startedAt: new Date().toISOString(), log: '' };
    await this.persist();
    this.running = true;
    void this.run(this.state.job.id);
    return this.state.job;
  }

  async rollback(releaseId: string): Promise<PublishOverview> {
    await this.ready;
    if (this.running || this.state.job.state === 'pending') throw new Error('Cannot rollback while a publish is in progress');
    const release = this.state.releases.find((candidate) => candidate.id === releaseId && candidate.verified);
    if (!release) throw new Error('Release is not eligible for rollback');
    const releasePath = path.join(this.config.releasesRoot, releaseId);
    await verifyRelease(releasePath);
    await fs.mkdir(path.dirname(this.config.currentReleasePath), { recursive: true });
    await switchSymlink(releasePath, this.config.currentReleasePath);
    this.state.activeReleaseId = releaseId;
    this.state.releases = this.state.releases.map((item) => ({ ...item, active: item.id === releaseId }));
    await this.appendLog(`Rolled back to ${releaseId}\n`);
    await this.persist();
    return this.overview();
  }

  private async restore(): Promise<void> {
    try {
      const parsed = JSON.parse(await fs.readFile(this.statePath, 'utf8')) as PersistedPublishState;
      if (parsed.version !== 1 || !parsed.job || !Array.isArray(parsed.releases)) throw new Error('Unsupported state');
      this.state = parsed;
      if (this.state.job.state === 'pending') {
        this.state.job = { ...this.state.job, state: 'failed', finishedAt: new Date().toISOString(), error: 'Publish was interrupted by an API restart' };
        await this.persist();
      }
    } catch {
      this.state = await this.reconstructState();
      await this.persist();
    }
  }

  private async reconstructState(): Promise<PersistedPublishState> {
    const entries = await fs.readdir(this.config.releasesRoot, { withFileTypes: true }).catch(() => []);
    const releases: ReleaseSummary[] = [];
    const currentTarget = await fs.readlink(this.config.currentReleasePath).catch(() => undefined);
    const currentReleasePath = currentTarget ? path.resolve(path.dirname(this.config.currentReleasePath), currentTarget) : undefined;
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const releasePath = path.resolve(this.config.releasesRoot, entry.name);
      const isCurrent = currentReleasePath === releasePath;
      let verified = await fs.stat(path.join(releasePath, '.verified.json')).then(() => true).catch(() => false);
      if (!verified && isCurrent) {
        verified = await verifyRelease(releasePath).then(() => true).catch(() => false);
      }
      if (verified) releases.push({ id: entry.name, createdAt: entry.name, verified: true, active: isCurrent });
    }
    releases.sort((a, b) => b.id.localeCompare(a.id));
    const activeReleaseId = releases.find((release) => release.active)?.id;
    return {
      ...initialState(),
      activeReleaseId,
      releases: releases.map((release) => ({ ...release, active: release.id === activeReleaseId })),
    };
  }

  private async run(jobId: string): Promise<void> {
    try {
      await this.buildRunner((chunk) => this.appendLog(chunk));
      const releasePath = path.join(this.config.releasesRoot, jobId);
      await copyDirectory(this.config.distRoot, releasePath);
      await verifyRelease(releasePath);
      await fs.writeFile(path.join(releasePath, '.verified.json'), `${JSON.stringify({ version: 1, id: jobId, verifiedAt: new Date().toISOString() }, null, 2)}\n`, 'utf8');
      await fs.mkdir(path.dirname(this.config.currentReleasePath), { recursive: true });
      await switchSymlink(releasePath, this.config.currentReleasePath);
      const release: ReleaseSummary = { id: jobId, createdAt: new Date().toISOString(), verified: true, active: true };
      this.state.activeReleaseId = jobId;
      this.state.releases = [release, ...this.state.releases.map((item) => ({ ...item, active: false })).filter((item) => item.id !== jobId)];
      this.state.job = { ...this.state.job, state: 'succeeded', finishedAt: new Date().toISOString(), releasePath, releaseId: jobId };
      await this.persist();
      await this.cleanupReleases();
      await this.persist();
    } catch (error) {
      this.state.job = { ...this.state.job, state: 'failed', finishedAt: new Date().toISOString(), error: error instanceof Error ? error.message : String(error) };
      await this.appendLog(`\nERROR: ${this.state.job.error}\n`);
      await this.persist();
    } finally {
      this.running = false;
    }
  }

  private async appendLog(chunk: string): Promise<void> {
    const max = this.config.publishLogMaxBytes ?? 64 * 1024;
    this.state.job.log = `${this.state.job.log ?? ''}${chunk}`.slice(-max);
    if (this.state.job.state === 'pending') await this.persist();
  }

  private async cleanupReleases(): Promise<void> {
    const keep = Math.max(2, this.config.releaseRetention ?? 5);
    const protectedIds = new Set([this.state.activeReleaseId, this.state.job.releaseId].filter(Boolean));
    const removable = this.state.releases.slice(keep).filter((release) => !protectedIds.has(release.id));
    const removed = await Promise.all(removable.map(async (release) => {
      try {
        await fs.rm(path.join(this.config.releasesRoot, release.id), { recursive: true, force: true });
        return release.id;
      } catch (error) {
        const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'UNKNOWN';
        await this.appendLog(`\nWARNING: Retention cleanup failed for ${release.id} (${code}); retained for retry.\n`);
        return undefined;
      }
    }));
    const removedIds = new Set(removed);
    this.state.releases = this.state.releases.filter((release) => !removedIds.has(release.id));
  }

  private persist(): Promise<void> {
    const snapshot = `${JSON.stringify(this.state, null, 2)}\n`;
    const writing = this.persistence.then(async () => {
      await fs.mkdir(this.stateDir, { recursive: true });
      const tmp = `${this.statePath}.next`;
      await fs.writeFile(tmp, snapshot, 'utf8');
      await fs.rename(tmp, this.statePath);
    });
    // Each caller still receives its own error; later writes can recover.
    this.persistence = writing.catch(() => {});
    return writing;
  }
}

export async function verifyRelease(releasePath: string): Promise<void> {
  const required = ['index.html', '404.html', 'sitemap.xml', 'robots.txt', 'atom.xml', 'data/manifest.json', 'data/search-index.json'];
  for (const relative of required) {
    const stat = await fs.stat(path.join(releasePath, relative)).catch(() => undefined);
    if (!stat?.isFile()) throw new Error(`Release is missing ${path.join(releasePath, relative)}`);
  }
  const manifest = validateSiteData(JSON.parse(await fs.readFile(path.join(releasePath, 'data/manifest.json'), 'utf8'))) as SiteData;
  if (manifest.version !== 2) throw new Error('Release manifest version is invalid');
  if (manifest.posts.some((post) => 'html' in post || !post.slug)) throw new Error('Release manifest contains invalid post summaries');
  for (const post of manifest.posts) {
    const payloadPath = path.join(releasePath, 'data', 'posts', `${encodeURIComponent(post.slug)}.json`);
    const payload = JSON.parse(await fs.readFile(payloadPath, 'utf8').catch(() => { throw new Error(`Release is missing ${payloadPath}`); })) as Record<string, unknown>;
    if (payload.slug !== post.slug || typeof payload.html !== 'string' || !Array.isArray(payload.headings)) throw new Error(`Article payload is invalid: ${post.slug}`);
    const routePath = path.join(releasePath, 'blog', encodeURIComponent(post.slug), 'index.html');
    const route = await fs.readFile(routePath, 'utf8').catch(() => { throw new Error(`Release is missing ${routePath}`); });
    const marker = `data-article-slug="${post.slug.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`;
    // Retained releases may predate the document-only image priority hints.
    const matchingBody =
      route.includes(payload.html) ||
      route.includes(prioritizePrerenderedArticleImages(payload.html));
    if (!route.includes('data-prerendered-article') || !route.includes(marker) || !matchingBody) {
      throw new Error(`Article route is missing pre-rendered content: ${post.slug}`);
    }
    for (const heading of payload.headings as Array<{ id?: unknown }>) {
      if (typeof heading.id !== 'string' || !route.includes(`id="${heading.id}"`)) throw new Error(`Article route is missing heading: ${post.slug}`);
    }
  }
  const index = await fs.readFile(path.join(releasePath, 'index.html'), 'utf8');
  const assetReferences = [...index.matchAll(/(?:src|href)="(\/[^"#?]+)"/g)].map((match) => match[1]).filter((item) => item.startsWith('/static/'));
  for (const asset of assetReferences) await fs.stat(path.join(releasePath, asset.slice(1))).catch(() => { throw new Error(`Release references missing asset ${asset}`); });
  const initialJs = assetReferences.filter((asset) => asset.endsWith('.js'));
  const initialBytes = (await Promise.all(initialJs.map(async (asset) => {
    const content = await fs.readFile(path.join(releasePath, asset.slice(1)), 'utf8');
    if (content.includes('后台内容加载失败') || content.includes('保存文章')) throw new Error('Public initial bundle contains owner workspace code');
    return Buffer.byteLength(content);
  }))).reduce((sum, bytes) => sum + bytes, 0);
  if (initialBytes > 270_000) throw new Error(`Public initial JavaScript budget exceeded: ${initialBytes}`);
  const hero = manifest.home.heroImage;
  if (hero) {
    const candidates = hero.sources.flatMap((source) => [...source.srcSet.matchAll(/(\/[^\s,]+)\s+\d+w/g)].map((match) => match[1]));
    const sizes = await Promise.all(candidates.map(async (candidate) => {
      const stat = await fs.stat(path.join(releasePath, candidate.slice(1))).catch(() => { throw new Error(`Release references missing responsive image ${candidate}`); });
      return stat.size;
    }));
    await fs.stat(path.join(releasePath, hero.src.slice(1))).catch(() => { throw new Error(`Release references missing responsive image ${hero.src}`); });
    if (!sizes.length || Math.min(...sizes) > 80_000) throw new Error('Responsive home image budget exceeded');
  }
}

async function runCommand(command: string, args: string[], onOutput: (chunk: string) => void | Promise<void>): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
    child.stdout.on('data', (data: Buffer) => void onOutput(data.toString('utf8')));
    child.stderr.on('data', (data: Buffer) => void onOutput(data.toString('utf8')));
    child.on('error', reject);
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`${command} ${args.join(' ')} exited with ${code}`)));
  });
}
