import type { CarriageMapDocument } from '../shared/carriageMap';
import type { TrafficDiagnostics } from '../shared/trafficDiagnostics';
import type {
  AboutContent,
  ApiResult,
  BlogPost,
  FriendLink,
  LabTool,
  PhotoEntry,
  PreparedAzurePhotoReference,
  PublishJob,
  PublishOverview,
} from '../shared/types';

let csrfToken = '';

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly fields: { path: string; message: string }[] = [],
  ) {
    super(message);
  }
}

async function requestWithHeaders<T>(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const method = (init.method ?? 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken)
    headers.set('X-CSRF-Token', csrfToken);

  const response = await fetch(`/api${path}`, {
    ...init,
    headers,
  });
  const result = (await response.json()) as ApiResult<T>;
  if (!result.ok) {
    if (response.status === 401) csrfToken = '';
    throw new ApiError(result.error.code, result.error.message, result.error.fields);
  }

  return { data: result.data, headers: response.headers };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  return (await requestWithHeaders<T>(path, init)).data;
}

export interface LabCatalog {
  tools: LabTool[];
  revision: string;
}

async function requestLab(init: RequestInit): Promise<LabCatalog> {
  const { data, headers } = await requestWithHeaders<LabTool[]>('/lab', init);
  const revision = headers.get('Lab-Revision');
  if (!revision || !/^"[a-f0-9]{64}"$/.test(revision)) {
    throw new ApiError('LAB_REVISION_REQUIRED', '未收到杂物间目录版本，请重试。');
  }
  return { tools: data, revision };
}

export const api = {
  caelorisUploads: () =>
    request<
      {
        hash: string;
        filename: string;
        count: number;
        routes: { id: string; name: string; tags: string[] }[];
      }[]
    >('/caeloris/uploads', {
      cache: 'no-store',
    }),
  uploadCaeloris: (file: File, routes: unknown[]) => {
    const body = new FormData();
    body.append('file', file, encodeURIComponent(file.name));
    body.append('routes', JSON.stringify(routes));
    return request<{ added: number }>('/caeloris/uploads', { method: 'POST', body });
  },
  renameCaeloris: (id: string, name: string) =>
    request<{ name: string }>('/caeloris/routes/' + encodeURIComponent(id), {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),
  removeCaeloris: (hash: string) =>
    request('/caeloris/uploads/' + encodeURIComponent(hash), { method: 'DELETE' }),
  guestbookAdmin: <T>(route: string, body?: unknown) =>
    request<T>(`/guestbook-admin/${route}`, {
      cache: 'no-store',
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
    }),
  trafficDiagnostics: () =>
    request<TrafficDiagnostics>('/traffic-diagnostics', { cache: 'no-store' }),
  carriageMap: () => request<CarriageMapDocument>('/carriage-map'),
  saveCarriageMap: (map: CarriageMapDocument) =>
    request<CarriageMapDocument>('/carriage-map', { method: 'PUT', body: JSON.stringify(map) }),
  session: () =>
    request<{ authenticated: boolean; csrfToken?: string }>('/session').then((result) => {
      csrfToken = result.csrfToken ?? '';
      return result;
    }),
  login: (password: string) =>
    request<{ authenticated: boolean; csrfToken?: string }>('/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }).then((result) => {
      csrfToken = result.csrfToken ?? '';
      return result;
    }),
  logout: () =>
    request<{ authenticated: boolean }>('/logout', { method: 'POST' }).then((result) => {
      csrfToken = '';
      return result;
    }),
  posts: () => request<BlogPost[]>('/posts'),
  savePost: (post: BlogPost, originalSlug?: string) =>
    request<BlogPost>(originalSlug ? `/posts/${encodeURIComponent(originalSlug)}` : '/posts', {
      method: originalSlug ? 'PUT' : 'POST',
      body: JSON.stringify(post),
    }),
  deletePost: (slug: string) =>
    request<{ deleted: boolean }>(`/posts/${slug}`, { method: 'DELETE' }),
  preview: (markdown: string) =>
    request<{ html: string }>('/preview/markdown', {
      method: 'POST',
      body: JSON.stringify({ markdown }),
    }),
  photos: () => request<PhotoEntry[]>('/photos'),
  uploadPhoto: (file: File) => {
    const body = new FormData();
    body.append('photo', file);
    return request<{
      id: string;
      url: string;
      path: string;
      thumbnailUrl: string;
      thumbnailPath: string;
    }>('/photos/upload', { method: 'POST', body });
  },
  prepareAzurePhoto: (url: string, id?: string) =>
    request<PreparedAzurePhotoReference>('/photos/azure', {
      method: 'POST',
      body: JSON.stringify({ url, id }),
    }),
  savePhotos: (photos: PhotoEntry[]) =>
    request<PhotoEntry[]>('/photos', { method: 'PUT', body: JSON.stringify(photos) }),
  lab: () => requestLab({ cache: 'no-store' }),
  saveLab: (tools: LabTool[], revision: string) =>
    requestLab({ method: 'PUT', headers: { 'If-Match': revision }, body: JSON.stringify(tools) }),
  friendLinks: () => request<FriendLink[]>('/friend-links'),
  saveFriendLinks: (links: FriendLink[]) =>
    request<FriendLink[]>('/friend-links', { method: 'PUT', body: JSON.stringify(links) }),
  about: () => request<AboutContent>('/about'),
  saveAbout: (content: AboutContent) =>
    request<AboutContent>('/about', { method: 'PUT', body: JSON.stringify(content) }),
  publish: () => request<PublishJob>('/publish', { method: 'POST' }),
  publishStatus: () => request<PublishJob>('/publish'),
  releases: () => request<PublishOverview>('/releases'),
  rollback: (id: string) =>
    request<PublishOverview>(`/releases/${encodeURIComponent(id)}/rollback`, { method: 'POST' }),
};
