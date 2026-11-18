import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs/promises';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';
import sharp from 'sharp';
import { verifyRasterPhoto } from '../../src/server/media/photoThumbnail';
import { isAzureBlobUrl, validateAzureBlobSas } from '../../src/shared/azurePhoto';
import type { ResponsiveImage } from '../../src/shared/types';

const hash = (value: string | Buffer) => crypto.createHash('sha256').update(value).digest('hex');
const unsafe = () => new Error('Unsafe cover destination');
type Address = { address: string; family: number };
type Resolver = (hostname: string) => Promise<Address[]>;
export function isPublicAddress(address: string): boolean {
  if (net.isIP(address) === 4) {
    const [a, b, c] = address.split('.').map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99) || (b === 0 && c === 2))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113)
    );
  }
  // Only global unicast, excluding documentation, protocol assignments and transition ranges.
  if (net.isIP(address) !== 6 || !/^[23][0-9a-f]{3}:/i.test(address)) return false;
  const reserved = new net.BlockList();
  for (const [subnet, prefix] of [
    ['2001::', 23],
    ['2001:db8::', 32],
    ['2002::', 16],
    ['3fff::', 20],
  ] as const)
    reserved.addSubnet(subnet, prefix, 'ipv6');
  return !reserved.check(address, 'ipv6');
}
export async function validateCoverDestination(
  source: string,
  lookup: Resolver = (hostname) => dns.lookup(hostname, { all: true }),
): Promise<{ url: URL; address: Address }> {
  let url: URL;
  try {
    url = new URL(source);
  } catch {
    throw unsafe();
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.hash ||
    (url.port && url.port !== '443')
  )
    throw unsafe();
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = net.isIP(hostname)
    ? [{ address: hostname, family: net.isIP(hostname) }]
    : await lookup(hostname);
  if (!addresses.length || addresses.some((item) => !isPublicAddress(item.address))) throw unsafe();
  return { url, address: addresses[0] };
}
export interface CoverOptions {
  publicRoot: string;
  mediaRoot: string;
  mediaBaseUrl: string;
  cacheRoot?: string;
  sourceOrigin?: string;
  maxBytes?: number;
  maxPixels?: number;
  timeoutMs?: number;
  warn?: (warning: string) => void;
}
type CoverInput = { data: Buffer; contentType?: string };

async function download(
  source: string,
  maxBytes: number,
  deadline: number,
  redirects = 0,
): Promise<CoverInput> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error('Cover timeout');
  // The deadline also covers DNS; pin its vetted address in the TLS connection's lookup.
  let dnsTimer: ReturnType<typeof setTimeout> | undefined;
  const destination = await Promise.race([
    validateCoverDestination(source),
    new Promise<never>((_, reject) => {
      dnsTimer = setTimeout(() => reject(new Error('Cover timeout')), remaining);
      dnsTimer.unref();
    }),
  ]).finally(() => clearTimeout(dnsTimer));
  if (Date.now() >= deadline) throw new Error('Cover timeout');
  return new Promise((resolve, reject) => {
    const req = https.get(
      destination.url,
      {
        agent: false,
        lookup: (_hostname, lookupOptions, callback) => {
          if (lookupOptions.all)
            (callback as (...args: unknown[]) => void)(null, [destination.address]);
          else callback(null, destination.address.address, destination.address.family);
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        if ([301, 302, 303, 307, 308].includes(status)) {
          // Redirect bodies are never image input: cancel the socket instead of
          // draining an unchecked body while the validated next hop downloads.
          response.on('error', () => {});
          response.destroy();
          if (redirects >= 3 || !response.headers.location) {
            reject(unsafe());
            return;
          }
          let target: string;
          try {
            target = new URL(response.headers.location, destination.url).href;
          } catch {
            reject(unsafe());
            return;
          }
          download(target, maxBytes, deadline, redirects + 1).then(resolve, reject);
          return;
        }
        const contentType = response.headers['content-type']?.toLowerCase();
        if (
          status !== 200 ||
          !contentType?.startsWith('image/') ||
          contentType.startsWith('image/svg+xml') ||
          Number(response.headers['content-length']) > maxBytes
        ) {
          response.on('error', () => {});
          response.destroy();
          reject(new Error('Cover response rejected'));
          return;
        }
        let size = 0;
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            response.destroy(new Error('Cover size limit'));
          } else chunks.push(chunk);
        });
        response.on('error', reject);
        response.on('end', () => resolve({ data: Buffer.concat(chunks, size), contentType }));
      },
    );
    const timer = setTimeout(
      () => req.destroy(new Error('Cover timeout')),
      Math.max(1, deadline - Date.now()),
    );
    req.on('close', () => clearTimeout(timer));
    req.on('error', reject);
  });
}
async function readInput(source: string, options: CoverOptions): Promise<CoverInput> {
  const maxBytes = options.maxBytes ?? 40 * 1024 * 1024;
  if (options.sourceOrigin && source.startsWith('/'))
    source = new URL(source, options.sourceOrigin).href;
  if (source.startsWith('/') && !source.startsWith('//')) {
    const raw = decodeURIComponent(source.split(/[?#]/)[0]);
    const base = options.mediaBaseUrl.replace(/\/$/, '');
    if (
      !base.startsWith('/') ||
      !raw.startsWith(`${base}/`) ||
      raw.includes('\\') ||
      raw.split('/').includes('..')
    )
      throw unsafe();
    const root = await fs.realpath(options.mediaRoot);
    const filename = await fs.realpath(path.join(root, raw.slice(base.length + 1)));
    if (!filename.startsWith(`${root}${path.sep}`)) throw unsafe();
    if ((await fs.stat(filename)).size > maxBytes) throw new Error('Cover size limit');
    return { data: await fs.readFile(filename) };
  }
  // Covers predate the owner photography SAS contract; anonymous/legacy HTTPS blobs
  // still use the same safe public download boundary, without relaxed photo validation.
  let isAzure = false;
  if (isAzureBlobUrl(source)) {
    try {
      validateAzureBlobSas(source);
      isAzure = true;
    } catch {}
  }
  const identity = isAzure ? new URL(source).origin + new URL(source).pathname : source;
  const cache = path.join(options.cacheRoot!, `${hash(identity)}.json`);
  // Rotating a validated SAS for the same blob reuses private bytes, never a public original.
  if (isAzure) {
    try {
      const prior = JSON.parse(await fs.readFile(cache, 'utf8'));
      if (prior.source !== hash(source))
        return {
          data: await fs.readFile(path.join(options.cacheRoot!, `${prior.bytes}.input`)),
          contentType: prior.contentType,
        };
    } catch {}
  }
  let input: CoverInput;
  try {
    input = await download(source, maxBytes, Date.now() + (options.timeoutMs ?? 30000));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    const transient =
      error instanceof Error &&
      (error.message === 'Cover timeout' ||
        ['ETIMEDOUT', 'ECONNRESET', 'EAI_AGAIN', 'ECONNREFUSED'].includes(code ?? ''));
    if (!transient) throw error;
    try {
      const prior = JSON.parse(await fs.readFile(cache, 'utf8'));
      const cached = await fs.readFile(path.join(options.cacheRoot!, `${prior.bytes}.input`));
      if (hash(cached) !== prior.bytes || cached.length > maxBytes) throw error;
      (options.warn ?? console.warn)(
        'Optional article cover refresh unavailable [TRANSIENT_CACHE_REUSE] (source redacted)',
      );
      return { data: cached, contentType: prior.contentType };
    } catch {
      throw error;
    }
  }
  const bytes = hash(input.data);
  await fs.writeFile(path.join(options.cacheRoot!, `${bytes}.input`), input.data, { mode: 0o600 });
  await fs.writeFile(
    cache,
    JSON.stringify({ source: hash(source), bytes, contentType: input.contentType }),
    {
      mode: 0o600,
    },
  );
  return input;
}
/** Presentation-only pipeline: original cover fields and article HTML are never rewritten. */
export async function prepareArticleCovers(
  posts: { cover?: string; coverImage?: ResponsiveImage }[],
  options: CoverOptions,
): Promise<void> {
  options = {
    ...options,
    cacheRoot: options.cacheRoot ?? path.join(process.cwd(), '.cache/article-covers'),
  };
  const output = path.join(options.publicRoot, 'generated/covers');
  await fs.mkdir(output, { recursive: true });
  await fs.mkdir(options.cacheRoot!, { recursive: true, mode: 0o700 });
  const retained = new Set<string>();
  const prepared = new Map<string, ResponsiveImage>();
  for (const post of posts) {
    delete post.coverImage;
    if (!post.cover?.trim()) continue;
    try {
      const prior = prepared.get(post.cover);
      if (prior) {
        post.coverImage = prior;
        continue;
      }
      const { data: input, contentType } = await readInput(post.cover, options);
      if (input.length > (options.maxBytes ?? 40 * 1024 * 1024))
        throw new Error('Cover size limit');
      const pipeline = () =>
        sharp(input, { limitInputPixels: options.maxPixels ?? 100_000_000 }).rotate();
      const metadata = await pipeline().metadata();
      verifyRasterPhoto(metadata, contentType);
      if (
        !metadata.width ||
        !metadata.height ||
        !['jpeg', 'png', 'webp', 'avif', 'heif'].includes(metadata.format ?? '') ||
        (metadata.pages ?? 1) > 1
      )
        throw new Error('Cover image rejected');
      const rotated = metadata.orientation && metadata.orientation >= 5;
      const width = rotated ? metadata.height : metadata.width;
      const height = rotated ? metadata.width : metadata.height;
      const widths = [480, 960, 1440].filter((w) => w <= width);
      if (!widths.length || (width < 1440 && !widths.includes(width))) widths.push(width);
      const candidateFiles: string[] = [];
      const id = hash(Buffer.concat([Buffer.from('cover-v1'), input])).slice(0, 20);
      const sources: ResponsiveImage['sources'] = [];
      let fallback = '';
      for (const format of ['avif', 'webp', 'jpeg'] as const) {
        const entries: string[] = [];
        for (const w of widths) {
          const name = `${id}-${w}.${format === 'jpeg' ? 'jpg' : format}`;
          const privateFile = path.join(options.cacheRoot!, name);
          let bytes: Buffer;
          try {
            bytes = await fs.readFile(privateFile);
          } catch {
            const cap = w <= 960 ? 120000 : 250000;
            let quality = format === 'avif' ? 52 : 72;
            do {
              bytes = await pipeline()
                .resize({ width: w, withoutEnlargement: true })
                [format]({ quality })
                .toBuffer();
              quality -= 8;
            } while (bytes.length > cap && quality >= 16);
            if (bytes.length > cap) throw new Error('Cover derivative budget');
            await fs.writeFile(privateFile, bytes, { mode: 0o600 });
          }
          await fs.writeFile(path.join(output, name), bytes);
          candidateFiles.push(name);
          entries.push(`/generated/covers/${name} ${w}w`);
          if (format === 'jpeg') fallback = `/generated/covers/${name}`;
        }
        if (format !== 'jpeg') sources.push({ format, srcSet: entries.join(', ') });
      }
      const image = {
        src: fallback,
        width,
        height,
        sizes: '(max-width: 700px) 100vw, 960px',
        sources,
      };
      candidateFiles.forEach((name) => retained.add(name));
      post.coverImage = image;
      prepared.set(post.cover, image);
    } catch (error) {
      const known: Record<string, string> = {
        'Unsafe cover destination': 'UNSAFE_DESTINATION',
        'Cover timeout': 'TIMEOUT',
        'Cover response rejected': 'RESPONSE_REJECTED',
        'Cover size limit': 'INPUT_SIZE',
        'Cover image rejected': 'IMAGE_REJECTED',
        'Cover derivative budget': 'DERIVATIVE_BUDGET',
      };
      const reason =
        error instanceof Error
          ? (known[error.message] ?? 'PROCESSING_FAILED')
          : 'PROCESSING_FAILED';
      (options.warn ?? console.warn)(
        `Optional article cover unavailable [${reason}] (source redacted)`,
      );
    }
  }
  for (const name of await fs.readdir(output))
    if (!retained.has(name)) await fs.rm(path.join(output, name), { recursive: true, force: true });
}
