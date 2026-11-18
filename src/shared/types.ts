export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string; fields?: ValidationIssue[]; retryAfterSeconds?: number } };

export interface ValidationIssue {
  path: string;
  message: string;
}

export type PublishState = 'idle' | 'pending' | 'succeeded' | 'failed';

export interface PostFrontmatter {
  title: string;
  slug: string;
  date: string;
  tags: string[];
  summary?: string;
  cover?: string;
  published: boolean;
}

export interface BlogPost {
  frontmatter: PostFrontmatter;
  body: string;
  path: string;
  revision?: string;
}

export interface PublicBlogPost {
  title: string;
  slug: string;
  date: string;
  tags: string[];
  summary?: string;
  cover?: string;
  coverImage?: ResponsiveImage;
  html: string;
}

export interface ArticleHeading {
  id: string;
  text: string;
  level: number;
}

export interface ReadingStats {
  wordCount: number;
  readingMinutes: number;
}

export interface PublicPostSummary extends Omit<PublicBlogPost, 'html'> {
  excerpt: string;
  wordCount: number;
  readingMinutes: number;
  previousSlug?: string;
  nextSlug?: string;
  relatedSlugs: string[];
}

export interface PublicArticlePayload extends PublicBlogPost {
  headings: ArticleHeading[];
  wordCount: number;
  readingMinutes: number;
  previousSlug?: string;
  nextSlug?: string;
  relatedSlugs: string[];
}

export interface ResponsiveImageSource {
  format: 'avif' | 'webp';
  srcSet: string;
}

export interface ResponsiveImage {
  src: string;
  width: number;
  height: number;
  sizes: string;
  sources: ResponsiveImageSource[];
}

export interface EditorialHome {
  dateBasis: string;
  recentPostSlugs: string[];
  rediscoverySlug?: string;
  photoIds: string[];
  labToolIds: string[];
  stats: {
    posts: number;
    photos: number;
    labTools: number;
    tags: number;
  };
  latestUpdate?: string;
  heroImage?: ResponsiveImage;
}

export interface ArchiveBucket {
  year: string;
  months: { month: string; count: number }[];
  count: number;
}

export interface SearchEntry {
  slug: string;
  title: string;
  date: string;
  tags: string[];
  summary: string;
  text: string;
}

export interface SearchIndex {
  version: 1;
  entries: SearchEntry[];
}

export interface PhotoEntry {
  id: string;
  title: string;
  date: string;
  location: string;
  imageUrl: string;
  thumbnailUrl?: string;
  exif?: string;
  tags: string[];
  published: boolean;
}

export interface PreparedAzurePhotoReference {
  id: string;
  imageUrl: string;
  thumbnailUrl: string;
  thumbnailPath: string;
  expiresAt: string;
  sourceLabel: string;
  reusedThumbnail: boolean;
}

export interface FriendLink {
  id: string;
  name: string;
  url: string;
  avatarUrl: string;
  enabled: boolean;
}

export type LabToolKind = 'external' | 'internal' | 'page';

type LabToolBase = {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  enabled: boolean;
};

export type LabTool =
  | {
      id: string;
      name: string;
      description: string;
      imageUrl: string;
      kind: 'external';
      url: string;
      enabled: boolean;
    }
  | {
      id: string;
      name: string;
      description: string;
      imageUrl: string;
      kind: 'internal';
      route: string;
      enabled: boolean;
    }
  | {
      id: string;
      name: string;
      description: string;
      imageUrl: string;
      kind: 'page';
      body: string;
      enabled: boolean;
    };

export type PublicLabTool =
  | Extract<LabTool, { kind: 'external' | 'internal' }>
  | (LabToolBase & {
      kind: 'page';
      html: string;
    });

export interface AboutContent {
  heading: string;
  intro: string;
  sections: {
    term: string;
    description: string;
  }[];
}

export interface SiteData {
  version: 2;
  posts: PublicPostSummary[];
  photos: PhotoEntry[];
  labTools: PublicLabTool[];
  friendLinks: FriendLink[];
  about: AboutContent;
  archives: ArchiveBucket[];
  home: EditorialHome;
  generatedAt: string;
}

export function isFriendLinkArray(value: unknown): value is FriendLink[] {
  return Array.isArray(value) && value.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const candidate = item as Record<string, unknown>;
    return typeof candidate.id === 'string'
      && typeof candidate.name === 'string'
      && typeof candidate.url === 'string'
      && typeof candidate.avatarUrl === 'string'
      && typeof candidate.enabled === 'boolean';
  });
}

function normalizeLabTool(item: unknown): LabTool | undefined {
  if (!item || typeof item !== 'object') return undefined;
  const candidate = item as Record<string, unknown>;
  if (typeof candidate.id !== 'string') return undefined;
  if (typeof candidate.name !== 'string') return undefined;
  if (typeof candidate.imageUrl !== 'string') return undefined;
  if (typeof candidate.enabled !== 'boolean') return undefined;

  const base = {
    id: candidate.id,
    name: candidate.name,
    description: typeof candidate.description === 'string' ? candidate.description : '',
    imageUrl: candidate.imageUrl,
    enabled: candidate.enabled,
  };

  if (candidate.kind === 'external' && typeof candidate.url === 'string') {
    return { ...base, kind: 'external', url: candidate.url };
  }
  if (candidate.kind === 'internal' && typeof candidate.route === 'string') {
    return { ...base, kind: 'internal', route: candidate.route };
  }
  if (candidate.kind === 'page' && typeof candidate.body === 'string') {
    return { ...base, kind: 'page', body: candidate.body };
  }

  return undefined;
}

export function normalizeLabTools(value: unknown): LabTool[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const tools = value.map(normalizeLabTool);
  return tools.every((tool): tool is LabTool => Boolean(tool)) ? tools : undefined;
}

export function isLabToolArray(value: unknown): value is LabTool[] {
  return Boolean(normalizeLabTools(value));
}

export interface PublishJob {
  id: string;
  state: PublishState;
  startedAt?: string;
  finishedAt?: string;
  releasePath?: string;
  releaseId?: string;
  log?: string;
  error?: string;
}

export interface ReleaseSummary {
  id: string;
  createdAt: string;
  active: boolean;
  verified: boolean;
}

export interface PublishOverview {
  job: PublishJob;
  activeReleaseId?: string;
  releases: ReleaseSummary[];
}
