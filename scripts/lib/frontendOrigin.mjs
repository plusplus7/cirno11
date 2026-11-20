import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { redactURL } from './loadingMetrics.mjs';

const hash = (body) => crypto.createHash('sha256').update(body).digest('hex');
const types = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** Private loopback-only fixture origin. No production credentials or mutations. */
export async function createFrontendOrigin({
  build,
  cache,
  prepare = false,
  source = 'https://plusplus7.com',
}) {
  build = path.resolve(build);
  cache = path.resolve(cache);
  await fs.mkdir(cache, { recursive: true, mode: 0o700 });
  const cert = path.join(cache, 'fixture-cert.pem'),
    key = path.join(cache, 'fixture-key.pem');
  try {
    await fs.access(cert);
  } catch {
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        key,
        '-out',
        cert,
        '-days',
        '30',
        '-subj',
        '/CN=localhost',
      ],
      { stdio: 'ignore' },
    );
    await fs.chmod(key, 0o600);
  }
  const misses = new Set();
  const browserBackground = new Set();
  const manifest = JSON.parse(await fs.readFile(path.join(build, 'data/manifest.json'), 'utf8'));
  const post = {
    frontmatter: {
      title: 'Frozen owner draft',
      slug: 'refactor-fixture',
      date: '2026-11-10',
      tags: [],
      published: false,
    },
    body: 'Frozen preview',
  };
  let authenticated = false;
  const api = (pathname) => {
    if (pathname === '/api/session') return { authenticated, csrfToken: 'fixture-only' };
    if (pathname === '/api/login') {
      authenticated = true;
      return { authenticated: true, csrfToken: 'fixture-only' };
    }
    if (pathname === '/api/logout') {
      authenticated = false;
      return { authenticated: false };
    }
    if (pathname === '/api/posts') return [post];
    if (pathname === '/api/photos') return manifest.photos;
    if (pathname === '/api/lab') return manifest.labTools;
    if (pathname === '/api/friend-links') return manifest.friendLinks || [];
    if (pathname === '/api/about') return manifest.about;
    if (pathname === '/api/publish') return { state: 'idle' };
    if (pathname === '/api/releases') return { job: { state: 'idle' }, releases: [] };
    if (pathname === '/api/carriage-map')
      return { version: 1, revision: 'fixture', placements: [], trips: [] };
    if (pathname === '/api/guestbook/config')
      return { enabled: false, sitekey: '', maxBodyLength: 2000 };
    if (pathname.startsWith('/api/guestbook/')) return { items: [] };
    if (pathname === '/api/guestbook-admin/threads') return { items: [], enabled: false };
    if (pathname === '/api/guestbook-admin/reports') return [];
    if (pathname === '/api/preview/markdown') return { html: '<p>Frozen preview</p>' };
    throw new Error('Unknown isolated API route');
  };
  async function fixture(url) {
    const id = hash(url),
      file = path.join(cache, `${id}.body`),
      metaFile = path.join(cache, `${id}.json`);
    try {
      const body = await fs.readFile(file),
        meta = JSON.parse(await fs.readFile(metaFile, 'utf8'));
      if (hash(body) !== meta.sha256 || body.length !== meta.bytes)
        throw new Error('Fixture integrity mismatch');
      return { body, type: meta.type, status: meta.status || 200 };
    } catch (error) {
      if (error.message === 'Fixture integrity mismatch') throw error;
    }
    if (!prepare) {
      misses.add(redactURL(url));
      throw new Error('Missing fixed media fixture');
    }
    const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
    const body = Buffer.from(await response.arrayBuffer()),
      type = response.headers.get('content-type') || 'application/octet-stream';
    await fs.writeFile(file, body, { mode: 0o600 });
    await fs.writeFile(
      metaFile,
      JSON.stringify({
        url: redactURL(url),
        sha256: hash(body),
        bytes: body.length,
        type,
        status: response.status,
      }),
      { mode: 0o600 },
    );
    return { body, type, status: response.status };
  }
  async function respond(req, res, secure = false) {
    try {
      const url = new URL(
        req.url.startsWith('http')
          ? req.url
          : `${secure ? 'https' : 'http'}://${req.headers.host}${req.url}`,
      );
      // Browser process services are outside page traffic and the frozen media workload.
      const background =
        (url.hostname === 'update.googleapis.com' && url.pathname === '/service/update2/json') ||
        (url.hostname === 'accounts.google.com' && url.pathname === '/ListAccounts') ||
        (url.hostname === 'android.clients.google.com' && url.pathname === '/checkin') ||
        (url.hostname === 'content-autofill.googleapis.com' &&
          url.pathname.startsWith('/v1/pages/')) ||
        (url.hostname === 'www.gstatic.com' &&
          url.pathname === '/ohttp_gateway/hpke_public_keys/sbc_prod');
      if (background) {
        browserBackground.add(
          url.origin +
            (url.hostname === 'content-autofill.googleapis.com'
              ? '/v1/pages/<redacted>'
              : url.pathname),
        );
        res.writeHead(204);
        res.end();
        return;
      }
      let body,
        type,
        immutable = false,
        privateAPI = false,
        status = 200;
      if (['localhost', '127.0.0.1'].includes(url.hostname)) {
        if (url.pathname.startsWith('/api/')) {
          body = Buffer.from(JSON.stringify({ ok: true, data: api(url.pathname) }));
          type = 'application/json';
          privateAPI = true;
        } else {
          let target = path.resolve(build, `.${decodeURIComponent(url.pathname)}`);
          if (target !== build && !target.startsWith(build + path.sep))
            throw new Error('Path outside build');
          try {
            if ((await fs.stat(target)).isDirectory()) target = path.join(target, 'index.html');
            body = await fs.readFile(target);
          } catch {
            if (url.pathname.startsWith('/media/'))
              ({ body, type, status } = await fixture(
                new URL(url.pathname + url.search, source).href,
              ));
            else if (!path.extname(url.pathname)) {
              target = path.join(build, 'index.html');
              body = await fs.readFile(target);
            } else {
              res.writeHead(404);
              res.end('Missing build asset');
              return;
            }
          }
          type ||= types[path.extname(target)] || 'application/octet-stream';
          immutable = /\/(static|generated)\//.test(url.pathname);
        }
      } else {
        ({ body, type, status } = await fixture(url.href));
        immutable = true;
      }
      const headers = {
        'Content-Type': type,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': privateAPI
          ? 'private, no-store'
          : immutable
            ? 'public, max-age=31536000, immutable'
            : 'no-cache',
        Vary: 'Accept-Encoding',
      };
      if (privateAPI && url.pathname === '/api/lab') headers['Lab-Revision'] = `"${hash(body)}"`;
      if (
        /javascript|json|text\/|svg/.test(type) &&
        /gzip/.test(req.headers['accept-encoding'] || '')
      ) {
        body = gzipSync(body);
        headers['Content-Encoding'] = 'gzip';
      }
      headers['Content-Length'] = body.length;
      res.writeHead(status, headers);
      res.end(body);
    } catch (error) {
      res.writeHead(502);
      res.end('Fixture unavailable');
      console.error(error.message);
    }
  }
  const tls = https.createServer(
    { key: await fs.readFile(key), cert: await fs.readFile(cert) },
    (q, s) => void respond(q, s, true),
  );
  const proxy = http.createServer((q, s) => void respond(q, s));
  const sockets = new Set();
  proxy.on('connection', (socket) => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });
  proxy.on('connect', (req, socket, head) => {
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head.length) socket.unshift(head);
    tls.emit('connection', socket);
  });
  await new Promise((resolve) => proxy.listen(0, '127.0.0.1', resolve));
  return {
    origin: `http://127.0.0.1:${proxy.address().port}`,
    manifest,
    misses,
    browserBackground,
    selectBuild: (next) => {
      build = path.resolve(next);
    },
    reset: () => {
      authenticated = false;
    },
    authenticate: () => {
      authenticated = true;
    },
    close: async () => {
      // HTTP closeAllConnections excludes sockets upgraded into CONNECT tunnels.
      for (const socket of sockets) socket.destroy();
      proxy.closeAllConnections();
      await new Promise((resolve) => proxy.close(resolve));
      tls.close();
    },
  };
}
