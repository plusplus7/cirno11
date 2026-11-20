import express from 'express';
import { caelorisRoutes } from './caeloris';
import { CarriageMapStore, CarriageMapError } from '../content/carriageMapStore';
import multer from 'multer';
import type { AppConfig } from '../config/env';
import { clearSessionCookie, createSessionToken, csrfTokenFor, hasOwnerSession, ownerSessionToken, requireOwner, requireOwnerMutation, revokeSessionToken, setSessionCookie } from '../auth/session';
import { ContentStoreError, type ContentStore } from '../content/store';
import { labRevision } from '../content/labRevision';
import { renderMarkdown } from '../content/markdown';
import type { AboutContent, FriendLink, LabTool, PhotoEntry } from '../../shared/types';
import { isFriendLinkArray, normalizeLabTools } from '../../shared/types';
import { InvalidPhotoFormatError } from '../media/photoThumbnail';
import type { MediaStorage } from '../media/mediaStorage';
import { AzurePhotoError, AzurePhotoService } from '../media/azurePhotoService';
import type { PublishService } from '../publish/publishService';
import { asyncHandler, fail, ok } from './http';
import { jsonRequest } from './jsonRequest';
import { validatePhotosForWrite } from '../../shared/validation';
import { proxyGuestbook } from './guestbookProxy';
import { readTrafficDiagnostics } from '../traffic/readTrafficDiagnostics';

const loginJson = jsonRequest('4kb');
const guestbookJson = jsonRequest('16kb');
const smallAdminJson = jsonRequest('64kb');
const contentJson = jsonRequest('25mb');

const photoUploadMaxBytes = 100 * 1024 * 1024;
const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: photoUploadMaxBytes,
    files: 1,
    fields: 0,
  },
});

export class PhotoUploadError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class LoginThrottle {
  private readonly attempts = new Map<string, { count: number; retryAt: number }>();
  constructor(private readonly limit = 5, private readonly windowMs = 15 * 60 * 1000) {}
  retryAfterSeconds(key: string, now = Date.now()): number {
    const attempt = this.attempts.get(key);
    return attempt && attempt.count >= this.limit && attempt.retryAt > now ? Math.ceil((attempt.retryAt - now) / 1000) : 0;
  }
  fail(key: string, now = Date.now()): void {
    const attempt = this.attempts.get(key);
    const count = attempt && attempt.retryAt > now ? attempt.count + 1 : 1;
    this.attempts.set(key, { count, retryAt: now + this.windowMs });
    if (this.attempts.size > 1000) this.attempts.delete(this.attempts.keys().next().value ?? '');
  }
  reset(key: string): void { this.attempts.delete(key); }
}

export async function storeUploadedPhoto(file: Express.Multer.File | undefined, mediaStorage: MediaStorage) {
  if (!file) {
    throw new PhotoUploadError(400, 'PHOTO_FILE_REQUIRED', '请选择要上传的照片文件。');
  }

  if (!file.mimetype.startsWith('image/')) {
    throw new PhotoUploadError(400, 'INVALID_PHOTO_TYPE', '照片上传只支持图片文件。');
  }

  return await mediaStorage.storePhoto({
    filename: file.originalname || 'photo.jpg',
    contentType: file.mimetype || 'image/jpeg',
    data: file.buffer,
  });
}

export async function prepareAzurePhotoReference(
  body: unknown,
  contentStore: ContentStore,
  azurePhotoService: AzurePhotoService,
) {
  const candidate = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  const url = typeof candidate.url === 'string' ? candidate.url : '';
  const id = typeof candidate.id === 'string' ? candidate.id : undefined;
  const existing = id ? (await contentStore.listPhotos()).find((photo) => photo.id === id) : undefined;
  if (id && !existing) {
    throw new AzurePhotoError(404, 'PHOTO_NOT_FOUND', '要更新的照片不存在。');
  }
  return await azurePhotoService.prepare({ url, existing });
}

function param(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] : value ?? '';
}

function sendLabCatalog(response: express.Response, tools: LabTool[]): void {
  const revision = `"${labRevision(tools)}"`;
  response.set({ 'Cache-Control': 'private, no-store', ETag: revision, 'Lab-Revision': revision });
  ok(response, tools);
}

export function createAdminRouter(
  config: AppConfig,
  contentStore: ContentStore,
  mediaStorage: MediaStorage,
  publishService: PublishService,
  azurePhotoService = new AzurePhotoService(mediaStorage),
  carriageMapStore = new CarriageMapStore(),
): express.Router {
  const router = express.Router();
  const caeloris = caelorisRoutes(config.localMediaRoot);
  router.get('/caeloris/routes', caeloris.list);
  router.get('/caeloris/routes/:id', caeloris.detail);
  const ownerOnly = requireOwner(config);
  const loginThrottle = new LoginThrottle();

  router.get('/session', (request, response) => {
    const token = ownerSessionToken(request);
    const authenticated = hasOwnerSession(request, config);
    ok(response, { authenticated, csrfToken: authenticated && token ? csrfTokenFor(token, config) : undefined });
  });

  const requireLoginBudget: express.RequestHandler = (request, response, next) => {
    const key = request.ip || request.socket.remoteAddress || 'unknown';
    const retryAfterSeconds = loginThrottle.retryAfterSeconds(key);
    if (retryAfterSeconds > 0) {
      response.setHeader('Retry-After', String(retryAfterSeconds));
      fail(response, 429, 'LOGIN_THROTTLED', 'Too many failed login attempts', undefined, retryAfterSeconds);
      return;
    }
    next();
  };

  router.post('/login', requireLoginBudget, loginJson, requireLoginBudget, (request, response) => {
    const key = request.ip || request.socket.remoteAddress || 'unknown';
    if (request.body?.password !== config.adminPassword) {
      loginThrottle.fail(key);
      fail(response, 401, 'INVALID_CREDENTIALS', 'Invalid admin password');
      return;
    }

    loginThrottle.reset(key);
    const token = createSessionToken(config);
    setSessionCookie(response, token, config);
    ok(response, { authenticated: true, csrfToken: csrfTokenFor(token, config) });
  });

  // Set the private cache policy before auth so rejected reads are also never cached.
  router.use('/traffic-diagnostics', (_request, response, next) => {
    response.setHeader('Cache-Control', 'private, no-store');
    next();
  });
  router.use('/guestbook-admin', (_req,res,next) => { res.set('Cache-Control','private, no-store'); next(); });
  router.use(ownerOnly);
  router.use(requireOwnerMutation(config));
  router.use('/caeloris', caeloris.owner);
  for (const route of ['threads','reports','replies'] as const) router.get(`/guestbook-admin/${route}`, asyncHandler((req,res) => proxyGuestbook(config,route,req,res)));
  for (const route of ['manage','reply'] as const) router.post(`/guestbook-admin/${route}`, guestbookJson, asyncHandler((req,res) => proxyGuestbook(config,route,req,res)));

  router.get('/traffic-diagnostics', asyncHandler(async (_request, response) => {
    const publicRoots = [config.localMediaRoot, config.distRoot, config.currentReleasePath, config.releasesRoot].filter((root): root is string => typeof root === 'string');
    ok(response, await readTrafficDiagnostics(config.trafficDiagnosticsRoot, Date.now(), publicRoots));
  }));

  router.post('/logout', (request, response) => {
    revokeSessionToken(ownerSessionToken(request), config);
    clearSessionCookie(response);
    ok(response, { authenticated: false });
  });

  router.get('/carriage-map', asyncHandler(async (_request, response) => {
    ok(response, await carriageMapStore.read());
  }));
  router.put('/carriage-map', contentJson, asyncHandler(async (request, response) => {
    try { ok(response, await carriageMapStore.save(request.body)); }
    catch (error) {
      if (error instanceof CarriageMapError) { fail(response,error.status,'CARRIAGE_MAP_INVALID',error.message); return; }
      throw error;
    }
  }));

  router.get('/posts', asyncHandler(async (_request, response) => {
    ok(response, await contentStore.listPosts());
  }));

  router.get('/posts/:slug', asyncHandler(async (request, response) => {
    const post = await contentStore.getPost(param(request.params.slug));
    if (!post) {
      fail(response, 404, 'POST_NOT_FOUND', 'Post not found');
      return;
    }

    ok(response, post);
  }));

  router.post('/posts', contentJson, asyncHandler(async (request, response) => {
    ok(response, await contentStore.savePost(request.body));
  }));

  router.put('/posts/:slug', contentJson, asyncHandler(async (request, response) => {
    ok(response, await contentStore.updatePost(param(request.params.slug), request.body));
  }));

  router.delete('/posts/:slug', asyncHandler(async (request, response) => {
    await contentStore.deletePost(param(request.params.slug));
    ok(response, { deleted: true });
  }));

  router.post('/preview/markdown', contentJson, (request, response) => {
    ok(response, { html: renderMarkdown(String(request.body?.markdown ?? '')) });
  });

  router.get('/photos', asyncHandler(async (_request, response) => {
    ok(response, await contentStore.listPhotos());
  }));

  router.post('/photos/upload', photoUpload.single('photo'), asyncHandler(async (request, response) => {
    try {
      ok(response, await storeUploadedPhoto(request.file, mediaStorage));
    } catch (error) {
      if (error instanceof InvalidPhotoFormatError) {
        fail(response, 415, 'INVALID_PHOTO_TYPE', '照片格式不受支持，或文件内容与媒体类型不一致。');
        return;
      }
      if (error instanceof PhotoUploadError) {
        fail(response, error.status, error.code, error.message);
        return;
      }
      throw error;
    }
  }));

  router.post('/photos/azure', smallAdminJson, asyncHandler(async (request, response) => {
    try {
      ok(response, await prepareAzurePhotoReference(request.body, contentStore, azurePhotoService));
    } catch (error) {
      if (error instanceof AzurePhotoError) {
        fail(response, error.status, error.code, error.message, [{ path: 'azureUrl', message: error.message }]);
        return;
      }
      throw error;
    }
  }));

  router.put('/photos', contentJson, asyncHandler(async (request, response) => {
    const photos = validatePhotosForWrite(request.body);
    try {
      const existingPhotos = await contentStore.listPhotos();
      ok(response, await contentStore.savePhotos(await azurePhotoService.prepareForSave(photos, existingPhotos)));
    } catch (error) {
      if (error instanceof AzurePhotoError) {
        fail(response, error.status, error.code, error.message);
        return;
      }
      throw error;
    }
  }));

  router.get('/lab', asyncHandler(async (_request, response) => {
    sendLabCatalog(response, await contentStore.listLabTools());
  }));

  router.put('/lab', contentJson, asyncHandler(async (request, response) => {
    const ifMatch = request.get('If-Match');
    if (!ifMatch) {
      return fail(response, 428, 'LAB_REVISION_REQUIRED', '请重新打开后台并读取杂物间目录后再保存。');
    }
    const match = /^"([a-f0-9]{64})"$/.exec(ifMatch);
    if (!match) {
      return fail(response, 400, 'INVALID_LAB_REVISION', '杂物间目录版本无效。');
    }
    const tools = normalizeLabTools(request.body);
    if (!tools) {
      fail(response, 400, 'INVALID_LAB_TOOLS', '杂物间入口必须是数组，并且每一项都需要 id、name、imageUrl、kind、enabled，以及对应的 url、route 或 Markdown body。');
      return;
    }

    try {
      sendLabCatalog(response, await contentStore.saveLabTools(tools, match[1]));
    } catch (error) {
      if (!(error instanceof ContentStoreError) || error.code !== 'CONTENT_CONFLICT') throw error;
      fail(response, 412, 'LAB_REVISION_CONFLICT', '杂物间目录已更新，请重新读取后再保存。');
    }
  }));

  router.get('/friend-links', asyncHandler(async (_request, response) => {
    ok(response, await contentStore.listFriendLinks());
  }));

  router.put('/friend-links', contentJson, asyncHandler(async (request, response) => {
    if (!isFriendLinkArray(request.body)) {
      fail(response, 400, 'INVALID_FRIEND_LINKS', '友情链接必须是数组，并且每一项都需要 id、name、url、avatarUrl 和 enabled。');
      return;
    }

    ok(response, await contentStore.saveFriendLinks(request.body as FriendLink[]));
  }));

  router.get('/about', asyncHandler(async (_request, response) => {
    ok(response, await contentStore.getAbout());
  }));

  router.put('/about', contentJson, asyncHandler(async (request, response) => {
    ok(response, await contentStore.saveAbout(request.body as AboutContent));
  }));

  router.post('/publish', asyncHandler(async (_request, response) => {
    ok(response, await publishService.start());
  }));

  router.get('/publish', asyncHandler(async (_request, response) => {
    ok(response, (await publishService.overview()).job);
  }));

  router.get('/releases', asyncHandler(async (_request, response) => {
    ok(response, await publishService.overview());
  }));

  router.post('/releases/:id/rollback', asyncHandler(async (request, response) => {
    ok(response, await publishService.rollback(param(request.params.id)));
  }));

  return router;
}
