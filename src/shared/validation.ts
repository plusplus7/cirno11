import { articleCoverImage } from './articleCover';
import type { ResponsiveImage } from './types';
import type { AboutContent, BlogPost, EditorialHome, FriendLink, LabTool, PhotoEntry, PublicArticlePayload, PublicPostSummary, SiteData, ValidationIssue } from './types';
import { AzurePhotoSourceError, isAzureBlobUrl, validateAzureBlobSas } from './azurePhoto';

export class ContentValidationError extends Error {
  readonly code = 'CONTENT_VALIDATION_FAILED';

  constructor(public readonly issues: ValidationIssue[], public readonly source = 'content') {
    super(`${source}: ${issues.map((issue) => `${issue.path} ${issue.message}`).join('; ')}`);
  }
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function requiredString(value: unknown, path: string, issues: ValidationIssue[]): value is string {
  if (typeof value !== 'string' || !value.trim()) {
    issues.push({ path, message: 'is required' });
    return false;
  }
  return true;
}

export function isSafeSlug(value: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value) && !value.includes('..') && value.length <= 160;
}

export function isParseableDate(value: string): boolean {
  return value.trim() !== '' && !Number.isNaN(Date.parse(value));
}

export function isCanonicalDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && isParseableDate(`${value}T00:00:00Z`);
}

export function isExternalUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isInternalRoute(value: string): boolean {
  return value.startsWith('/') && !value.startsWith('//') && !value.includes('\\');
}

export function assertUnique(values: string[], path: string): void {
  const seen = new Set<string>();
  const duplicate = values.find((value) => seen.has(value) || !seen.add(value));
  if (duplicate) throw new ContentValidationError([{ path, message: `contains duplicate value "${duplicate}"` }]);
}

export function validatePost(value: unknown, source = 'post', requireCanonicalDate = false): BlogPost {
  const issues: ValidationIssue[] = [];
  const candidate = record(value);
  const frontmatter = record(candidate?.frontmatter);
  requiredString(frontmatter?.title, 'frontmatter.title', issues);
  if (requiredString(frontmatter?.slug, 'frontmatter.slug', issues) && !isSafeSlug(frontmatter.slug)) {
    issues.push({ path: 'frontmatter.slug', message: 'must use URL-safe letters, numbers, dots, underscores, or hyphens' });
  }
  if (requiredString(frontmatter?.date, 'frontmatter.date', issues)) {
    const valid = requireCanonicalDate ? isCanonicalDate(frontmatter.date) : isParseableDate(frontmatter.date);
    if (!valid) issues.push({ path: 'frontmatter.date', message: requireCanonicalDate ? 'must use YYYY-MM-DD' : 'must be a valid date' });
  }
  if (!Array.isArray(frontmatter?.tags) || !frontmatter.tags.every((tag) => typeof tag === 'string')) {
    issues.push({ path: 'frontmatter.tags', message: 'must be an array of strings' });
  }
  if (typeof frontmatter?.published !== 'boolean') issues.push({ path: 'frontmatter.published', message: 'must be a boolean' });
  if (frontmatter?.summary !== undefined && typeof frontmatter.summary !== 'string') issues.push({ path: 'frontmatter.summary', message: 'must be a string' });
  if (frontmatter?.cover !== undefined && typeof frontmatter.cover !== 'string') issues.push({ path: 'frontmatter.cover', message: 'must be a string' });
  if (typeof candidate?.body !== 'string') issues.push({ path: 'body', message: 'must be a string' });
  if (typeof candidate?.path !== 'string') issues.push({ path: 'path', message: 'must be a string' });
  if (issues.length) throw new ContentValidationError(issues, source);
  return value as BlogPost;
}

export function validatePosts(posts: unknown, source = 'posts'): BlogPost[] {
  if (!Array.isArray(posts)) throw new ContentValidationError([{ path: source, message: 'must be an array' }], source);
  const validated = posts.map((post, index) => validatePost(post, `${source}[${index}]`));
  assertUnique(validated.map((post) => post.frontmatter.slug.toLowerCase()), `${source}.slug`);
  return validated;
}

function validateIds(items: Array<{ id: string }>, source: string) {
  assertUnique(items.map((item) => item.id), `${source}.id`);
}

export function validatePhotos(value: unknown, source = 'photos'): PhotoEntry[] {
  if (!Array.isArray(value)) throw new ContentValidationError([{ path: source, message: 'must be an array' }], source);
  const issues: ValidationIssue[] = [];
  value.forEach((item, index) => {
    const photo = record(item);
    for (const field of ['id', 'title', 'date', 'imageUrl']) requiredString(photo?.[field], `${source}[${index}].${field}`, issues);
    if (typeof photo?.id === 'string' && !isSafeSlug(photo.id)) issues.push({ path: `${source}[${index}].id`, message: 'must be path-safe' });
    if (typeof photo?.date === 'string' && !isParseableDate(photo.date)) issues.push({ path: `${source}[${index}].date`, message: 'must be a valid date' });
    if (!Array.isArray(photo?.tags)) issues.push({ path: `${source}[${index}].tags`, message: 'must be an array' });
    if (typeof photo?.published !== 'boolean') issues.push({ path: `${source}[${index}].published`, message: 'must be a boolean' });
    if (photo?.thumbnailUrl !== undefined && typeof photo.thumbnailUrl !== 'string') issues.push({ path: `${source}[${index}].thumbnailUrl`, message: 'must be a string' });
    if (photo?.exif !== undefined && (typeof photo.exif !== 'string' || photo.exif.length > 512)) issues.push({ path: `${source}[${index}].exif`, message: 'must be text up to 512 characters' });
    if (typeof photo?.imageUrl === 'string' && isAzureBlobUrl(photo.imageUrl)) {
      if (typeof photo.thumbnailUrl !== 'string' || !photo.thumbnailUrl.trim()) {
        issues.push({ path: `${source}[${index}].thumbnailUrl`, message: 'is required for an Azure photo' });
      }
    }
  });
  if (issues.length) throw new ContentValidationError(issues, source);
  validateIds(value as PhotoEntry[], source);
  return value as PhotoEntry[];
}

export function validatePhotosForWrite(value: unknown, source = 'photos'): PhotoEntry[] {
  const photos = validatePhotos(value, source);
  const issues: ValidationIssue[] = [];
  photos.forEach((photo, index) => {
    if (!isAzureBlobUrl(photo.imageUrl)) return;
    try {
      validateAzureBlobSas(photo.imageUrl);
    } catch (error) {
      issues.push({
        path: `${source}[${index}].imageUrl`,
        message: error instanceof AzurePhotoSourceError ? error.message : 'Azure SAS 无效。',
      });
    }
  });
  if (issues.length) throw new ContentValidationError(issues, source);
  return photos;
}

export function validateLabTools(value: unknown, source = 'lab'): LabTool[] {
  if (!Array.isArray(value)) throw new ContentValidationError([{ path: source, message: 'must be an array' }], source);
  const issues: ValidationIssue[] = [];
  value.forEach((item, index) => {
    const tool = record(item);
    for (const field of ['id', 'name', 'imageUrl']) requiredString(tool?.[field], `${source}[${index}].${field}`, issues);
    if (typeof tool?.description !== 'string') issues.push({ path: `${source}[${index}].description`, message: 'must be a string' });
    if (typeof tool?.enabled !== 'boolean') issues.push({ path: `${source}[${index}].enabled`, message: 'must be a boolean' });
    if (tool?.kind === 'external' && (typeof tool.url !== 'string' || !isExternalUrl(tool.url))) issues.push({ path: `${source}[${index}].url`, message: 'must be an HTTP(S) URL' });
    else if (tool?.kind === 'internal' && (typeof tool.route !== 'string' || !isInternalRoute(tool.route))) issues.push({ path: `${source}[${index}].route`, message: 'must be an internal route' });
    else if (tool?.kind === 'page' && typeof tool.body !== 'string') issues.push({ path: `${source}[${index}].body`, message: 'must be Markdown text' });
    else if (!['external', 'internal', 'page'].includes(String(tool?.kind))) issues.push({ path: `${source}[${index}].kind`, message: 'is invalid' });
  });
  if (issues.length) throw new ContentValidationError(issues, source);
  validateIds(value as LabTool[], source);
  return value as LabTool[];
}

export function validateFriendLinks(value: unknown, source = 'friend-links'): FriendLink[] {
  if (!Array.isArray(value)) throw new ContentValidationError([{ path: source, message: 'must be an array' }], source);
  const issues: ValidationIssue[] = [];
  value.forEach((item, index) => {
    const link = record(item);
    for (const field of ['id', 'name', 'avatarUrl']) requiredString(link?.[field], `${source}[${index}].${field}`, issues);
    if (typeof link?.url !== 'string' || !isExternalUrl(link.url)) issues.push({ path: `${source}[${index}].url`, message: 'must be an HTTP(S) URL' });
    if (typeof link?.enabled !== 'boolean') issues.push({ path: `${source}[${index}].enabled`, message: 'must be a boolean' });
  });
  if (issues.length) throw new ContentValidationError(issues, source);
  validateIds(value as FriendLink[], source);
  return value as FriendLink[];
}

export function validateAbout(value: unknown, source = 'about'): AboutContent {
  const issues: ValidationIssue[] = [];
  const about = record(value);
  requiredString(about?.heading, `${source}.heading`, issues);
  requiredString(about?.intro, `${source}.intro`, issues);
  if (!Array.isArray(about?.sections)) issues.push({ path: `${source}.sections`, message: 'must be an array' });
  else about.sections.forEach((section, index) => {
    const item = record(section);
    requiredString(item?.term, `${source}.sections[${index}].term`, issues);
    requiredString(item?.description, `${source}.sections[${index}].description`, issues);
  });
  if (issues.length) throw new ContentValidationError(issues, source);
  return value as AboutContent;
}

function nonNegativeInteger(value: unknown, path: string, issues: ValidationIssue[]): value is number {
  if (!Number.isInteger(value) || Number(value) < 0) {
    issues.push({ path, message: 'must be a non-negative integer' });
    return false;
  }
  return true;
}

function positiveInteger(value: unknown, path: string, issues: ValidationIssue[]): value is number {
  if (!Number.isInteger(value) || Number(value) < 1) {
    issues.push({ path, message: 'must be a positive integer' });
    return false;
  }
  return true;
}

function validateStringArray(value: unknown, path: string, issues: ValidationIssue[]): value is string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    issues.push({ path, message: 'must be an array of strings' });
    return false;
  }
  return true;
}

export function validatePublicPostSummaries(value: unknown, source = 'manifest.posts'): PublicPostSummary[] {
  if (!Array.isArray(value)) throw new ContentValidationError([{ path: source, message: 'must be an array' }], source);
  const issues: ValidationIssue[] = [];
  value.forEach((item, index) => {
    const post = record(item);
    for (const field of ['title', 'slug', 'date', 'excerpt']) requiredString(post?.[field], `${source}[${index}].${field}`, issues);
    if (post?.coverImage !== undefined && !articleCoverImage(post.coverImage as ResponsiveImage)) issues.push({path: `${source}[${index}].coverImage`, message: 'must be generated responsive cover metadata'});
    validateStringArray(post?.tags, `${source}[${index}].tags`, issues);
    validateStringArray(post?.relatedSlugs, `${source}[${index}].relatedSlugs`, issues);
    nonNegativeInteger(post?.wordCount, `${source}[${index}].wordCount`, issues);
    positiveInteger(post?.readingMinutes, `${source}[${index}].readingMinutes`, issues);
    if ('html' in (post ?? {})) issues.push({ path: `${source}[${index}].html`, message: 'must not be present in the manifest' });
  });
  if (issues.length) throw new ContentValidationError(issues, source);
  assertUnique((value as PublicPostSummary[]).map((post) => post.slug), `${source}.slug`);
  return value as PublicPostSummary[];
}

export function validateArticlePayload(value: unknown, source = 'article'): PublicArticlePayload {
  const article = record(value);
  const issues: ValidationIssue[] = [];
  for (const field of ['title', 'slug', 'date', 'html']) requiredString(article?.[field], `${source}.${field}`, issues);
  if (article?.coverImage !== undefined && !articleCoverImage(article.coverImage as ResponsiveImage)) issues.push({path: `${source}.coverImage`, message: 'must be generated responsive cover metadata'});
  validateStringArray(article?.tags, `${source}.tags`, issues);
  validateStringArray(article?.relatedSlugs, `${source}.relatedSlugs`, issues);
  nonNegativeInteger(article?.wordCount, `${source}.wordCount`, issues);
  positiveInteger(article?.readingMinutes, `${source}.readingMinutes`, issues);
  if (!Array.isArray(article?.headings)) issues.push({ path: `${source}.headings`, message: 'must be an array' });
  else {
    const ids: string[] = [];
    article.headings.forEach((heading, index) => {
      const item = record(heading);
      if (requiredString(item?.id, `${source}.headings[${index}].id`, issues)) ids.push(item.id);
      requiredString(item?.text, `${source}.headings[${index}].text`, issues);
      if (![2, 3, 4].includes(Number(item?.level))) issues.push({ path: `${source}.headings[${index}].level`, message: 'must be 2, 3, or 4' });
    });
    try { assertUnique(ids, `${source}.headings.id`); } catch (error) {
      if (error instanceof ContentValidationError) issues.push(...error.issues);
    }
  }
  if (issues.length) throw new ContentValidationError(issues, source);
  return value as PublicArticlePayload;
}

export function validateEditorialHome(value: unknown, source = 'manifest.home'): EditorialHome {
  const home = record(value);
  const issues: ValidationIssue[] = [];
  if (!isCanonicalDate(String(home?.dateBasis ?? ''))) issues.push({ path: `${source}.dateBasis`, message: 'must use YYYY-MM-DD' });
  validateStringArray(home?.recentPostSlugs, `${source}.recentPostSlugs`, issues);
  validateStringArray(home?.photoIds, `${source}.photoIds`, issues);
  validateStringArray(home?.labToolIds, `${source}.labToolIds`, issues);
  if (home?.rediscoverySlug !== undefined && typeof home.rediscoverySlug !== 'string') issues.push({ path: `${source}.rediscoverySlug`, message: 'must be a string' });
  const stats = record(home?.stats);
  for (const field of ['posts', 'photos', 'labTools', 'tags']) nonNegativeInteger(stats?.[field], `${source}.stats.${field}`, issues);
  if (home?.latestUpdate !== undefined && !isParseableDate(String(home.latestUpdate))) issues.push({ path: `${source}.latestUpdate`, message: 'must be a valid date' });
  if (home?.heroImage !== undefined) {
    const image = record(home.heroImage);
    requiredString(image?.src, `${source}.heroImage.src`, issues);
    positiveInteger(image?.width, `${source}.heroImage.width`, issues);
    positiveInteger(image?.height, `${source}.heroImage.height`, issues);
    requiredString(image?.sizes, `${source}.heroImage.sizes`, issues);
    if (!Array.isArray(image?.sources) || !image.sources.every((item) => {
      const candidate = record(item);
      return (candidate?.format === 'avif' || candidate?.format === 'webp') && typeof candidate.srcSet === 'string' && candidate.srcSet.length > 0;
    })) issues.push({ path: `${source}.heroImage.sources`, message: 'must contain AVIF or WebP source sets' });
  }
  if (issues.length) throw new ContentValidationError(issues, source);
  return value as EditorialHome;
}

export function validateSiteData(value: unknown): SiteData {
  const candidate = record(value);
  if (candidate?.version !== 2 || !Array.isArray(candidate.posts) || !Array.isArray(candidate.archives)
    || !Array.isArray(candidate.photos) || !Array.isArray(candidate.labTools) || !Array.isArray(candidate.friendLinks)) {
    throw new ContentValidationError([{ path: 'manifest', message: 'has an unsupported or invalid shape' }], 'manifest');
  }
  const posts = validatePublicPostSummaries(candidate.posts);
  validatePhotos(candidate.photos, 'manifest.photos');
  validateFriendLinks(candidate.friendLinks, 'manifest.friendLinks');
  validateAbout(candidate.about, 'manifest.about');
  const home = validateEditorialHome(candidate.home);
  const postSlugs = new Set(posts.map((post) => post.slug));
  const photoIds = new Set((candidate.photos as PhotoEntry[]).map((photo) => photo.id));
  const labIds = new Set((candidate.labTools as Array<{ id: string }>).map((tool) => tool.id));
  const broken = [
    ...home.recentPostSlugs.filter((slug) => !postSlugs.has(slug)).map((slug) => `home post ${slug}`),
    ...(home.rediscoverySlug && !postSlugs.has(home.rediscoverySlug) ? [`home rediscovery ${home.rediscoverySlug}`] : []),
    ...home.photoIds.filter((id) => !photoIds.has(id)).map((id) => `home photo ${id}`),
    ...home.labToolIds.filter((id) => !labIds.has(id)).map((id) => `home lab ${id}`),
  ];
  if (broken.length) throw new ContentValidationError(broken.map((message) => ({ path: 'manifest.home', message: `references missing ${message}` })), 'manifest');
  return value as SiteData;
}
