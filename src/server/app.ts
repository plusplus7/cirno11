import express from 'express';
import { extname } from 'node:path';
import type { AppConfig } from './config/env';
import type { ContentStore } from './content/store';
import type { MediaStorage } from './media/mediaStorage';
import type { PublishService } from './publish/publishService';
import { createAdminRouter } from './routes/adminRoutes';
import { fail } from './routes/http';
import { ContentValidationError } from '../shared/validation';
import { ContentStoreError } from './content/store';
import type { AzurePhotoService } from './media/azurePhotoService';

export function createApp(
  config: AppConfig,
  contentStore: ContentStore,
  mediaStorage: MediaStorage,
  publishService: PublishService,
  azurePhotoService?: AzurePhotoService,
): express.Express {
  const app = express();

  app.set('trust proxy', 'loopback');
  app.disable('x-powered-by');
  app.use(applySecurityHeaders);
  app.use('/media', express.static(config.localMediaRoot, {
    setHeaders(response, filename) {
      switch (extname(filename).toLowerCase()) {
        case '.avif': response.setHeader('Content-Type', 'image/avif'); break;
        case '.heif': response.setHeader('Content-Type', 'image/heif'); break;
        case '.heic': response.setHeader('Content-Type', 'image/heic'); break;
      }
    },
  }));
  app.use('/api', createAdminRouter(config, contentStore, mediaStorage, publishService, azurePhotoService));

  app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    if (error instanceof ContentValidationError) {
      fail(response, 400, error.code, error.message, error.issues);
      return;
    }
    if (error instanceof ContentStoreError) {
      const status = error.code === 'POST_NOT_FOUND' ? 404 : error.code.includes('CONFLICT') || error.code === 'CONTENT_MOVE_INCOMPLETE' ? 409 : 500;
      fail(response, status, error.code, error.message);
      return;
    }
    if (error instanceof Error && error.name === 'MulterError') {
      const code = 'code' in error && typeof error.code === 'string' ? error.code : 'MULTIPART_ERROR';
      const status = code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const message = code === 'LIMIT_FILE_SIZE'
        ? '照片文件过大，请上传 100MB 以内的图片。'
        : error.message;
      fail(response, status, code, message);
      return;
    }

    if (error instanceof Error && 'type' in error) {
      switch (error.type) {
        case 'media.unsupported':
        case 'encoding.unsupported':
        case 'charset.unsupported':
          fail(response, 415, 'UNSUPPORTED_ENCODING', 'Use uncompressed UTF-8 JSON');
          return;
        case 'entity.too.large':
          fail(response, 413, 'REQUEST_TOO_LARGE', 'JSON request is too large');
          return;
        case 'entity.parse.failed':
          fail(response, 400, 'INVALID_JSON', 'Invalid JSON request');
          return;
      }
    }

    const message = error instanceof Error ? error.message : 'Unexpected server error';
    fail(response, 500, 'SERVER_ERROR', message);
  });

  return app;
}

export function applySecurityHeaders(_request: express.Request, response: express.Response, next: express.NextFunction): void {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'");
  next();
}
