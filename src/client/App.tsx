import {scheduleRoomIntent,cancelRoomIntent,prefetchRoom} from './carriageIntent';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import type { AnchorHTMLAttributes, ComponentType, MouseEvent } from 'react';
import siteData from './generated/site-data.json';
import type { FriendLink, PhotoEntry, PublicArticlePayload, PublicLabTool, PublicPostSummary, SearchEntry, SearchIndex, SiteData } from '../shared/types';
import './styles/app.css';
const ArticleReadingExperience = lazy(() => import('./ArticleReadingExperience').then(module => ({default:module.ArticleReadingExperience})));
const Guestbook = lazy(() => import('./guestbook/Guestbook').catch(() => ({default: () => <section role="alert">留言区暂不可用。<button onClick={() => window.location.reload()}>重试</button></section>})));
const ReadingRadio = lazy(() => import('./reading-radio/ReadingRadio').catch(() => ({default: () => <section role="alert"><h1>电台暂未接通</h1><button onClick={() => window.location.reload()}>重新接收</button><a href="/">回到博客</a></section>})));
const CarriageEntry = lazy(() => import('./CarriageEntry').catch(() => ({default: () => <section role="alert" style={{padding:24}}><h1>车厢暂时未能打开</h1><button onClick={() => window.location.reload()}>重试</button> <a href="/blog">前往旧博客</a></section>})));
const HomeCarriageMotion = lazy(() => import('./HomeCarriageMotion').catch(() => ({default: () => <></>})));
import { ArticleCover } from './ArticleCover';
import { blogSearchStatus, decodePublicPathSegment, filterPublicPosts, highlightSegments, loadArticlePayload, normalizePublicPath, parseBlogFilters, shouldHandleInternalNavigation, shouldShowArchiveRail, titleForPath, updateBlogFilterUrl } from './publicRouting';
import { focusedPhotoUrl, initialPhotoImageStage, nextPhotoImageStage, photoImageSource } from './photoImage';

const data = siteData as unknown as SiteData;
const headerAvatar = new URL('./assets/fox-header-avatar.webp', import.meta.url).href;
const adminRoute = '/plusplus7_admin_portal';

const ownerProfile = {
  head: 'plusplus7',
  name: '我是加七',
  intro: '新的博客系统已上线',
  links: [
    { label: '文章', path: '/blog' },
    { label: '摄影', path: '/photos' },
    { label: '杂物间', path: '/lab' },
    { label: '关于我', path: '/about' },
  ],
};

const publicNav = [
  { label: '留言', path: '/guestbook' },
  { label: '文章', path: '/blog' },
  { label: '摄影', path: '/photos' },
  { label: '杂物间', path: '/lab' },
  { label: '关于', path: '/about' },
];

type Navigate = (path: string) => void;

function route(): string {
  return `${window.location.pathname}${window.location.search}`;
}

function pathFrom(nextPath: string): string {
  return normalizePublicPath(new URL(nextPath, window.location.origin).pathname);
}

function SiteLink({ href, navigate, onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; navigate: Navigate }) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    const anchor = event.currentTarget;
    if (!shouldHandleInternalNavigation({
      button: event.button,
      defaultPrevented: event.defaultPrevented,
      metaKey: event.metaKey,
      ctrlKey: event.ctrlKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
      target: anchor.target,
      download: anchor.hasAttribute('download'),
    }, anchor.href, window.location.origin)) return;
    event.preventDefault();
    const url = new URL(anchor.href);
    navigate(`${url.pathname}${url.search}${url.hash}`);
  };

  return <a {...props} href={href} onClick={handleClick} />;
}

export function App() {
  const [locationKey, setLocationKey] = useState(route());
  const path = pathFrom(locationKey);

  useEffect(() => {
    const onPop = () => setLocationKey(route());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (nextPath: string) => {
    window.history.pushState({}, '', nextPath);
    setLocationKey(route());
  };

  useEffect(() => updateDocumentMetadata(path), [path]);

  if (path === adminRoute) {
    return (
      <main className="admin-app">
        <AdminRoute />
      </main>
    );
  }

  if (path === '/lab/reading-radio') return <Suspense fallback={<a href="/">正在调谐电台 · 返回博客</a>}><ReadingRadio /></Suspense>;

  if (path === '/lab/carriage') return <main className="public-app carriage-app"><Suspense fallback={<a href="/blog">正在打开车厢 · 返回博客</a>}><CarriageEntry data={data} /></Suspense></main>;

  const blogSlug = path.startsWith('/blog/') ? decodePublicPathSegment(path.slice(6)) : undefined;
  const labId = path.startsWith('/lab/') ? decodePublicPathSegment(path.slice(5)) : undefined;

  return (
    <main className="public-app">
      <PublicShell path={path} navigate={navigate}>
        {path.startsWith('/blog/') ? (
          blogSlug === undefined ? <NotFound navigate={navigate} /> : <BlogDetail slug={blogSlug} navigate={navigate} />
        ) : path === '/blog' ? (
          <BlogList navigate={navigate} />
        ) : path === '/guestbook' ? (
          <Suspense fallback={<p role="status">正在读取留言区…</p>}><Guestbook key={locationKey} /></Suspense>
        ) : path === '/photos' ? (
          <Photos />
        ) : path.startsWith('/lab/') ? (
          labId === undefined ? <NotFound navigate={navigate} /> : <LabDetail id={labId} navigate={navigate} />
        ) : path === '/lab' ? (
          <Lab />
        ) : path === '/about' ? (
          <About />
        ) : path === '/' ? (
          <Home navigate={navigate} />
        ) : (
          <NotFound navigate={navigate} />
        )}
      </PublicShell>
    </main>
  );
}

function AdminRoute() {
  const [attempt, setAttempt] = useState(0);
  const [Component, setComponent] = useState<ComponentType>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    void import('./AdminApp').then((module) => {
      if (active) setComponent(() => module.default);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);
  if (failed) return <div className="admin-route-state" role="alert"><p>后台资源加载失败。</p><button onClick={() => setAttempt((value) => value + 1)}>重试</button></div>;
  if (!Component) return <div className="admin-route-state" role="status">正在加载后台工作区…</div>;
  return <Component />;
}

function PublicShell({ children, path, navigate }: { children: React.ReactNode; path: string; navigate: Navigate }) {
  const tagCounts = useMemo(() => getTagCounts(data.posts), []);
  const friendLinks = data.friendLinks ?? [];
  const isHome = path === '/';
  const showArchiveRail = shouldShowArchiveRail(path);
  const isReading = path.startsWith('/blog/');

  return (
    <div className="site-frame">
      <a className="skip-link" href="#page-content">跳转到内容</a>
      <header className="site-header">
        <SiteLink className="brand-mark" href="/" navigate={navigate}><img className="brand-avatar" src={headerAvatar} alt="" width={28} height={28} />{ownerProfile.head}</SiteLink>
        <nav className="site-nav" aria-label="Public navigation">
          {publicNav.map((item) => (
            <SiteLink aria-current={isActivePath(path, item.path) ? 'page' : undefined} className={isActivePath(path, item.path) ? 'active' : ''} href={item.path} key={item.path} navigate={navigate}>
              {item.label}
            </SiteLink>
          ))}
        </nav>
      </header>
      <div className={`archive-layout ${isHome ? 'home-shell' : ''} ${isReading ? 'reading-shell' : ''}`}>
        <div className="content-stage" id="page-content" tabIndex={-1}>{children}</div>
        {showArchiveRail && (
          <aside className="archive-aside" aria-label="Archive profile">
            <div className="profile-card">
              <h2>{ownerProfile.name}</h2>
              <p>{ownerProfile.intro}</p>
              <div className="profile-links">
                {ownerProfile.links.map((link) => (
                  <SiteLink href={link.path} key={link.path} navigate={navigate}>{link.label}</SiteLink>
                ))}
              </div>
            </div>
            <div className="aside-block">
              <dl className="stat-list">
                <div><dt>文章</dt><dd>{data.posts.length}</dd></div>
                <div><dt>标签</dt><dd>{Object.keys(tagCounts).length}</dd></div>
              </dl>
            </div>
            {friendLinks.length > 0 && <FriendLinksAside links={friendLinks} />}
          </aside>
        )}
      </div>
      <SiteFooter />
    </div>
  );
}

function FriendLinksAside({ links }: { links: FriendLink[] }) {
  return (
    <div className="aside-block friend-links-block">
      <p className="aside-title">友情链接</p>
      <div className="friend-link-list">
        {links.map((link) => (
          <a className="friend-link" href={link.url} key={link.id} target="_blank" rel="noreferrer">
            <img src={link.avatarUrl} alt="" />
            <span>{link.name}</span>
          </a>
        ))}
      </div>
    </div>
  );
}

function SiteFooter() {
  return (
    <footer className="site-footer">
      <span><a href="https://beian.miit.gov.cn/" target="_blank" rel="noreferrer">蜀ICP备15023168号-1</a></span>
      <span>© Copyright 2014 - 2026 plusplus7.com</span>
      <span>Designer & Author: plusplus7</span>
      <span>ECS & Azure</span>
    </footer>
  );
}

export function Home({ navigate }: { navigate: (path: string) => void }) {
  const recent = data.home.recentPostSlugs.map((slug) => data.posts.find((post) => post.slug === slug)).filter((post): post is PublicPostSummary => Boolean(post));
  const [lead, ...supporting] = recent;
  const photos = data.home.photoIds.map((id) => data.photos.find((photo) => photo.id === id)).filter((photo): photo is PhotoEntry => Boolean(photo));
  const tools = data.home.labToolIds.map((id) => data.labTools.find((tool) => tool.id === id)).filter((tool): tool is PublicLabTool => Boolean(tool));

  return (
    <section className="page page-home">
      <header className="home-editorial-header">
        <div className="home-introduction">
          <p className="eyebrow">plusplus7 / Personal Archive</p>
          <h1>我是加七</h1>
          <p>I'm plusplus7</p>
          <p className="home-intro-note">技术笔记、旅行见闻，和镜头里的日常。</p>
          <SiteLink className="text-link" href="/about" navigate={navigate}>认识加七 →</SiteLink>
        </div>
        {data.home.heroImage && <SiteLink className="home-carriage-entry" onPointerEnter={scheduleRoomIntent} onPointerLeave={cancelRoomIntent} onFocus={prefetchRoom} aria-label="进入加七的旅行车厢" href="/lab/carriage" navigate={navigate}><picture>
          {data.home.heroImage.sources.map((source) => <source key={source.format} type={`image/${source.format}`} srcSet={source.srcSet} sizes={data.home.heroImage?.sizes} />)}
          <img src={data.home.heroImage.src} width={data.home.heroImage.width} height={data.home.heroImage.height} alt="" loading="eager" fetchPriority="high" />
        </picture><Suspense fallback={null}><HomeCarriageMotion /></Suspense><span className="home-carriage-invitation" aria-hidden="true"><span>点击进入车厢</span><span className="home-carriage-invitation-arrow">⟶</span></span></SiteLink>}
      </header>
      <dl className="home-stats" aria-label="公开归档统计">
        <div><dt>文章</dt><dd>{data.home.stats.posts}</dd></div>
        <div><dt>标签</dt><dd>{data.home.stats.tags}</dd></div>
        <div><dt>照片</dt><dd>{data.home.stats.photos}</dd></div>
        <div><dt>Lab</dt><dd>{data.home.stats.labTools}</dd></div>
        {data.home.latestUpdate && <div><dt>最近更新</dt><dd>{formatDate(data.home.latestUpdate)}</dd></div>}
      </dl>
      <section className="home-module" aria-labelledby="home-recent-title">
        <SectionHeading eyebrow="Recent Writing" id="home-recent-title" title="最近文章"><SiteLink className="text-link" href="/blog" navigate={navigate}>查看全部 →</SiteLink></SectionHeading>
        {lead ? <div className="home-writing-layout">
          <article className="home-lead-story">
            <p className="post-meta">{formatDate(lead.date)} · {lead.readingMinutes} 分钟</p>
            <SiteLink className="post-title-link" href={`/blog/${lead.slug}`} navigate={navigate}>{lead.title}</SiteLink>
            <p>{postExcerpt(lead)}</p>
            <TagList tags={lead.tags} />
            <ArticleCover cover={lead.cover} coverImage={lead.coverImage} title={lead.title} />
          </article>
          {supporting.length > 0 && <div className="home-supporting-stories">{supporting.map((post) => <article key={post.slug}>
            <p className="post-meta">{formatDate(post.date)} · {post.readingMinutes} 分钟</p>
            <SiteLink className="post-title-link" href={`/blog/${post.slug}`} navigate={navigate}>{post.title}</SiteLink>
            <p>{postExcerpt(post)}</p>
            <ArticleCover cover={post.cover} coverImage={post.coverImage} title={post.title} />
          </article>)}</div>}
        </div> : <HomeEmpty title="还没有公开文章" body="写作归档准备好后，会从这里开始。" />}
      </section>
      <div className="home-feature-grid">
        <section className="home-module" aria-labelledby="home-photos-title"><SectionHeading eyebrow="Through the Lens" id="home-photos-title" title="摄影片段"><SiteLink className="text-link" href="/photos" navigate={navigate}>查看摄影 →</SiteLink></SectionHeading>
          {photos.length ? <div className="home-photo-strip">{photos.map((photo) => <SiteLink key={photo.id} aria-label={`查看摄影：${photo.title}`} href="/photos" navigate={navigate}><PhotoImage photo={photo} alt="" /><span>{photo.title}</span></SiteLink>)}</div> : <HomeEmpty title="摄影尚未上架" body="新的影像会在这里出现。" />}
        </section>
      </div>
      <p className="carriage-entry-link"><SiteLink href="/lab/carriage" navigate={navigate}>旅行车厢 · 实验：换个地方，翻翻我的收藏</SiteLink></p>
      <section className="home-module" aria-labelledby="home-lab-title"><SectionHeading eyebrow="Lab Notes" id="home-lab-title" title="杂物间精选"><SiteLink className="text-link" href="/lab" navigate={navigate}>进入 Lab →</SiteLink></SectionHeading>
        {tools.length ? <div className="home-lab-index">{tools.map((tool, index) => <SiteLink key={tool.id} href={labToolHref(tool)} navigate={navigate}><span className="lab-index-number">{String(index + 1).padStart(2, '0')}</span><span><strong>{tool.name}</strong><small>{tool.description || '打开项目'}</small></span><span aria-hidden="true">↗</span></SiteLink>)}</div> : <HomeEmpty title="Lab 正在整理" body="工具和小实验准备好后会陈列在这里。" />}
      </section>
      <p className="carriage-entry-link"><SiteLink href="/lab/reading-radio" navigate={navigate}>沿途阅读电台 · 实验：为自己调一段旅程</SiteLink></p>
      <nav className="home-archive-nav" aria-label="归档入口"><SiteLink href="/blog" navigate={navigate}>文章归档</SiteLink><SiteLink href="/photos" navigate={navigate}>摄影归档</SiteLink><SiteLink href="/about" navigate={navigate}>关于我</SiteLink></nav>
    </section>
  );
}

function SectionHeading({ children, eyebrow, id, title }: { children?: React.ReactNode; eyebrow?: string; id: string; title: string }) {
  return <div className="home-module-heading"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2 id={id}>{title}</h2></div>{children}</div>;
}

function TagList({ tags }: { tags: string[] }) {
  return <div className="tags">{tags.map((tag) => <span key={tag}>{tag}</span>)}</div>;
}

function HomeEmpty({ title, body }: { title: string; body: string }) {
  return <div className="home-empty"><strong>{title}</strong><p>{body}</p></div>;
}

function PhotoImage({ photo, alt, priority = false }: { photo: PhotoEntry; alt: string; priority?: boolean }) {
  const [stage, setStage] = useState(() => initialPhotoImageStage(photo));
  useEffect(() => setStage(initialPhotoImageStage(photo)), [photo.id, photo.imageUrl, photo.thumbnailUrl]);
  const source = photoImageSource(photo, stage);

  if (!source) {
    return <div className="photo-unavailable" role="img" aria-label={alt || `${photo.title} 暂不可用`}>图片暂不可用</div>;
  }

  return (
    <img
      src={source}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      referrerPolicy="no-referrer"
      onError={() => setStage((current) => nextPhotoImageStage(photo, current))}
    />
  );
}

function About() {
  const about = data.about;

  return (
    <section className="page page-about">
      <PageHeader eyebrow="About" title="关于我" description="个人简历和一些可公开的背景信息。" />
      <div className="about-card" aria-labelledby="about-profile-title">
        <h2 id="about-profile-title">{about.heading}</h2>
        <p>{about.intro}</p>
        <dl className="resume-list">
          {about.sections.map((section) => (
            <div key={section.term}>
              <dt>{section.term}</dt>
              <dd>{section.description}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function BlogList({ navigate }: { navigate: (path: string) => void }) {
  const filters = parseBlogFilters(window.location.search);
  const { tag, query, year, month } = filters;
  const [searchOpen, setSearchOpen] = useState(() => Boolean(query));
  const [filtersOpen, setFiltersOpen] = useState(() => Boolean(tag || year || month));
  const [searchDraft, setSearchDraft] = useState(query);
  useEffect(() => {
    setSearchDraft(query);
    if (query) setSearchOpen(true);
    if (tag || year || month) setFiltersOpen(true);
  }, [query, tag, year, month]);
  const [searchIndex, setSearchIndex] = useState<SearchIndex>();
  const [searchError, setSearchError] = useState(false);
  const tags = useMemo(() => Object.entries(getTagCounts(data.posts)).sort(([a], [b]) => a.localeCompare(b)), []);
  useEffect(() => {
    if (!query || searchIndex || searchError) return;
    void fetch('/data/search-index.json').then((response) => {
      if (!response.ok) throw new Error('Search index unavailable');
      return response.json() as Promise<SearchIndex>;
    }).then(setSearchIndex).catch(() => setSearchError(true));
  }, [query, searchIndex, searchError]);
  useEffect(() => {
    setSearchDraft(query);
    if (query) setSearchOpen(true);
    setSearchError(false);
  }, [query]);
  useEffect(() => {
    if (tag || year || month) setFiltersOpen(true);
  }, [tag, year, month]);
  const searchSlugs = query && searchIndex ? new Set(rankEntries(searchIndex.entries, query).map((entry) => entry.slug)) : undefined;
  const searchStatus = blogSearchStatus(query, Boolean(searchIndex), searchError);
  const searchLoading = searchStatus === 'loading';
  const posts = searchLoading || searchStatus === 'error' ? [] : filterPublicPosts(data.posts, filters, searchSlugs);
  const updateFilters = (changes: Record<string, string>) => {
    navigate(updateBlogFilterUrl(window.location.search, changes));
  };

  return (
    <section className="page">
      <PageHeader eyebrow="Article Archive" title="文章" description="技术笔记、解题报告、旅行、游戏和生活记录。" />
      <div className="archive-toolbar" aria-label="文章归档工具">
        <p className="archive-result" role="status">{searchLoading ? '正在搜索…' : searchError ? '搜索暂不可用' : `${posts.length} 篇文章`}</p>
        <button aria-label="搜索文章" aria-controls="archive-search-panel" aria-expanded={searchOpen} className={searchOpen || query ? 'active' : ''} onClick={() => setSearchOpen((visible) => !visible)} type="button">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>{query && <span className="archive-dot" />}
        </button>
        <button aria-label="筛选归档" aria-controls="archive-filter-panel" aria-expanded={filtersOpen} className={filtersOpen || tag || year ? 'active' : ''} onClick={() => setFiltersOpen((visible) => !visible)} type="button">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 6h18M6 12h12M9 18h6"/></svg>{(tag || year || month) && <span className="archive-dot" />}
        </button>
      </div>
      {(searchOpen || filtersOpen) && (query || tag || year || month) && <div className="archive-condition-summary"><span>{[query && `搜索：${query}`, year && `${year}${month ? ` / ${month}月` : ''}`, tag && `#${tag}`].filter(Boolean).join(' · ')}</span><button type="button" onClick={() => { setSearchDraft(''); navigate('/blog'); }}>清除条件</button></div>}
      {searchOpen && <form aria-busy={searchLoading} className="archive-search" id="archive-search-panel" onSubmit={(event) => {
        event.preventDefault();
        updateFilters({ q: searchDraft.trim() });
      }}>
        <label htmlFor="archive-search-input">搜索标题、标签和正文</label>
        <div className="archive-search-row">
          <input autoFocus id="archive-search-input" value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} placeholder="输入关键词" />
          <button disabled={searchLoading} type="submit">搜索</button>
          {query && <button type="button" onClick={() => { setSearchDraft(''); updateFilters({ q: '' }); }}>清除</button>}
        </div>
      </form>}
      {filtersOpen && <div className="archive-filter-panel" id="archive-filter-panel">
        <div><p className="filter-label">时间</p><div className="filter-bar">
          <button aria-pressed={!year} className={!year ? 'active' : ''} onClick={() => updateFilters({ year: '', month: '' })}>全部 <span>{data.posts.length}</span></button>
          {data.archives.map((bucket) => <span key={bucket.year}>
            <button aria-pressed={year === bucket.year && !month} className={year === bucket.year && !month ? 'active' : ''} onClick={() => updateFilters({ year: bucket.year, month: '' })}>{bucket.year}<span>{bucket.count}</span></button>
            {year === bucket.year && bucket.months.map((item) => <button aria-pressed={month === item.month} className={month === item.month ? 'active' : ''} key={item.month} onClick={() => updateFilters({ year: bucket.year, month: item.month })}>{item.month}月<span>{item.count}</span></button>)}
          </span>)}
        </div></div>
        <div><p className="filter-label">标签</p><div className="filter-bar">
          <button aria-pressed={!tag} className={!tag ? 'active' : ''} onClick={() => updateFilters({ tag: '' })}>全部 <span>{data.posts.length}</span></button>
          {tags.map(([item, count]) => <button aria-pressed={tag === item} className={tag === item ? 'active' : ''} key={item} onClick={() => updateFilters({ tag: item })}>{item}<span>{count}</span></button>)}
        </div></div>
      </div>}

      <div aria-busy={searchLoading} className="post-list">
        {searchLoading ? <div className="search-loading" role="status">正在加载搜索索引…</div> : posts.length > 0 ? posts.map((post) => (
          <article className="post-row" key={post.slug}>
            <div className="post-date"><time dateTime={post.date}>{formatDate(post.date)}</time><span>{post.readingMinutes} 分钟阅读</span></div>
            <div className="post-row-content">
              <ArticleCover cover={post.cover} coverImage={post.coverImage} title={post.title} />
              <SiteLink className="post-title-link" href={`/blog/${post.slug}`} navigate={navigate}><HighlightText text={post.title} query={query} /></SiteLink>
              <p><HighlightText text={postExcerpt(post)} query={query} /></p>
              <div className="tags">{post.tags.map((item) => <span key={item}><HighlightText text={item} query={query} /></span>)}</div>
            </div>
          </article>
        )) : (
          <EmptyState
            title={searchError ? '搜索暂不可用' : '没有匹配的文章'}
            role={searchError ? 'alert' : undefined}
            body={searchError ? '搜索索引加载失败，请稍后重试。' : '换一个条件，或者回到完整文章列表。'}
            actionLabel={searchError ? '重试' : '查看全部'}
            actionHref={searchError ? undefined : '/blog'}
            navigate={navigate}
            onAction={searchError ? () => setSearchError(false) : undefined}
          />
        )}
      </div>
    </section>
  );
}

function HighlightText({ text, query }: { text: string; query: string }) {
  return <>{highlightSegments(text, query).map((part, index) => part.match ? <mark key={`${index}-${part.text}`}>{part.text}</mark> : part.text)}</>;
}

function BlogDetail({ slug, navigate }: { slug: string; navigate: (path: string) => void }) {
  const summary = data.posts.find((item) => item.slug === slug);
  const [post, setPost] = useState<PublicArticlePayload>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setPost(undefined);
    setFailed(false);
    if (!summary) return;
    void loadArticlePayload(slug).then((payload) => {
      setPost(payload);
      updateDocumentMetadata(`/blog/${slug}`, payload);
    }).catch(() => setFailed(true));
  }, [slug, summary, attempt]);
  const prerendered = typeof document === 'undefined' ? undefined : document.querySelector<HTMLElement>('[data-prerendered-article]');
  const hasMatchingPrerender = prerendered?.dataset.articleSlug === slug;
  useLayoutEffect(() => {
    const fallback = document.querySelector<HTMLElement>('[data-prerendered-article]');
    if (post || (fallback && fallback.dataset.articleSlug !== slug)) fallback?.remove();
  }, [post, slug]);
  if (!summary) {
    return (
      <section className="page">
        <EmptyState title="Post not found" body="这篇文章不在当前公开归档中。" actionLabel="返回文章列表" actionHref="/blog" navigate={navigate} />
      </section>
    );
  }
  if (failed) return hasMatchingPrerender ? null : <section className="page"><EmptyState title="文章加载失败" body="正文暂时不可用，请重试加载。" actionLabel="重试" onAction={() => setAttempt((value) => value + 1)} role="alert" /></section>;
  if (!post) return hasMatchingPrerender ? null : <section className="page"><EmptyState title="正在加载文章" body="正在读取这篇文章的独立内容包。" role="status" /></section>;
  const related = post.relatedSlugs.map((item) => data.posts.find((candidate) => candidate.slug === item)).filter((item): item is PublicPostSummary => Boolean(item));

  return (
    <article className="article page">
      <SiteLink className="back-link" href="/blog" navigate={navigate}>← 返回文章列表</SiteLink>
      <header className="article-header">
        <p className="eyebrow">{formatDate(post.date)}</p>
        <h1>{post.title}</h1>
        {post.summary && <p className="article-summary">{post.summary}</p>}
        <TagList tags={post.tags} />
        <ArticleCover cover={post.cover} coverImage={post.coverImage} title={post.title} priority />
      </header>
      <Suspense fallback={<div className="article-body" dangerouslySetInnerHTML={{__html:post.html}} />}><ArticleReadingExperience post={post} /></Suspense>
      <Suspense fallback={<p role="status">正在读取留言区…</p>}><Guestbook key={slug} articleKey={slug} /></Suspense>
      <nav className="article-navigation" aria-label="文章导航">
        {post.previousSlug && <SiteLink href={`/blog/${post.previousSlug}`} navigate={navigate}>← 上一篇</SiteLink>}
        {post.nextSlug && <SiteLink href={`/blog/${post.nextSlug}`} navigate={navigate}>下一篇 →</SiteLink>}
      </nav>
      {related.length > 0 && <aside className="related-posts"><h2>相关文章</h2>{related.map((item) => <SiteLink className="text-link" href={`/blog/${item.slug}`} key={item.slug} navigate={navigate}>{item.title}</SiteLink>)}</aside>}
    </article>
  );
}

function NotFound({ navigate }: { navigate: (path: string) => void }) {
  return <section className="page"><EmptyState title="页面未找到" body="这个地址不属于当前公开档案。" actionLabel="回到主页" actionHref="/" navigate={navigate} /></section>;
}

function Photos() {
  const [selectedPhoto, setSelectedPhoto] = useState<PhotoEntry | undefined>();
  const grouped = data.photos.reduce<Record<string, PhotoEntry[]>>((groups, photo) => {
    groups[photo.date] = [...(groups[photo.date] ?? []), photo];
    return groups;
  }, {});
  const groups = Object.entries(grouped).sort(([a], [b]) => b.localeCompare(a));

  useEffect(() => {
    if (!selectedPhoto) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedPhoto(undefined);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedPhoto]);

  return (
    <section className="page">
      <PageHeader eyebrow="Photography" title="摄影" description="按拍摄日期整理照片，保留地点和当时的片段。" />
      {groups.length > 0 ? groups.map(([date, photos]) => (
        <section className="photo-group" key={date}>
          <div className="date-marker">
            <span>{formatDate(date)}</span>
            <small>{photos.length} photo{photos.length === 1 ? '' : 's'}</small>
          </div>
          <div className="photo-grid">
            {photos.map((photo) => (
              <figure className="photo-card" key={photo.id}>
                <button className="photo-card-button" type="button" onClick={() => setSelectedPhoto(photo)} aria-label={`Open ${photo.title}`}>
                  <PhotoImage photo={photo} alt={photo.title} />
                  <span className="photo-card-caption">
                    <strong>{photo.title}</strong>
                    <span>{photo.location || 'Unknown location'}</span>
                  </span>
                </button>
              </figure>
            ))}
          </div>
        </section>
      )) : (
        <EmptyState title="摄影栏目已就绪" body="上传并发布照片后，这里会按日期展示照片和地点。" />
      )}
      {selectedPhoto && (
        <div className="photo-modal" role="dialog" aria-modal="true" aria-label={selectedPhoto.title} onClick={() => setSelectedPhoto(undefined)}>
          <div className="photo-modal-body" onClick={(event) => event.stopPropagation()}>
            <button className="photo-modal-close" type="button" onClick={() => setSelectedPhoto(undefined)} aria-label="Close photo">Close</button>
            <img src={focusedPhotoUrl(selectedPhoto)} alt={selectedPhoto.title} referrerPolicy="no-referrer" />
            <div className="photo-modal-caption">
              <strong>{selectedPhoto.title}</strong>
              <span>{selectedPhoto.location || 'Unknown location'} / {formatDate(selectedPhoto.date)}</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function Lab() {
  const tools = enabledTools(data.labTools);

  return (
    <section className="page">
      <PageHeader eyebrow="Lab" title="杂物间" description="小工具、外部项目和临时实验的入口。" />
      <p><a href="/lab/carriage">旅行车厢 · 实验</a> — 文章、照片、卡带与沿途的记忆。</p>
      {tools.length > 0 ? (
        <div className="tool-grid">
          {tools.map((tool) => (
            <a className="tool-card" key={tool.id} href={labToolHref(tool)}>
              <img src={tool.imageUrl} alt="" />
              <span>{labToolKindLabel(tool)}</span>
              <strong>{tool.name}</strong>
              {tool.description && <p>{tool.description}</p>}
              <small>{labToolHref(tool)}</small>
            </a>
          ))}
        </div>
      ) : (
        <EmptyState title="杂物间还在整理" body="这里会放外部链接、内部工具和一些轻量实验。" />
      )}
    </section>
  );
}

function LabDetail({ id, navigate }: { id: string; navigate: (path: string) => void }) {
  const tool = enabledTools(data.labTools).find((item) => item.kind === 'page' && item.id === id);

  if (!tool || tool.kind !== 'page') {
    return (
      <section className="page">
        <EmptyState title="页面不在杂物间" body="这个杂物间页面不存在，或者尚未公开。" actionLabel="返回杂物间" actionHref="/lab" navigate={navigate} />
      </section>
    );
  }

  return (
    <article className="article page lab-detail-page">
      <SiteLink className="back-link" href="/lab" navigate={navigate}>← 返回杂物间</SiteLink>
      <header className="article-header">
        <p className="eyebrow">Lab Page</p>
        <h1>{tool.name}</h1>
        {tool.description && <p className="article-summary">{tool.description}</p>}
      </header>
      <img className="lab-detail-image" src={tool.imageUrl} alt="" />
      <div className="article-body" dangerouslySetInnerHTML={{ __html: tool.html }} />
    </article>
  );
}

function PageHeader({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <header className="page-header">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  );
}

function EmptyState({ title, body, actionLabel, actionHref, navigate, onAction, role }: { title: string; body: string; actionLabel?: string; actionHref?: string; navigate?: Navigate; onAction?: () => void; role?: 'alert' | 'status' }) {
  return (
    <div className="empty-state" role={role}>
      <h2>{title}</h2>
      <p>{body}</p>
      {actionLabel && actionHref && navigate && <SiteLink href={actionHref} navigate={navigate}>{actionLabel}</SiteLink>}
      {actionLabel && onAction && <button onClick={onAction}>{actionLabel}</button>}
    </div>
  );
}

function getTagCounts(posts: PublicPostSummary[]): Record<string, number> {
  return posts.reduce<Record<string, number>>((counts, post) => {
    for (const tag of post.tags) {
      counts[tag] = (counts[tag] ?? 0) + 1;
    }
    return counts;
  }, {});
}

function enabledTools<T extends { enabled: boolean }>(tools: T[]): T[] {
  return tools.filter((tool) => tool.enabled);
}

function labToolHref(tool: PublicLabTool): string {
  if (tool.kind === 'external') return tool.url;
  if (tool.kind === 'internal') return tool.route;
  return `/lab/${encodeURIComponent(tool.id)}`;
}

function labToolKindLabel(tool: PublicLabTool): string {
  if (tool.kind === 'external') return 'External';
  if (tool.kind === 'internal') return 'Internal';
  return 'Page';
}

function isActivePath(current: string, target: string): boolean {
  if (target === '/') return current === '/';
  return current.startsWith(target);
}

function postExcerpt(post: PublicPostSummary): string {
  return post.summary || post.excerpt || 'No excerpt available.';
}

function rankEntries(entries: SearchEntry[], rawQuery: string): SearchEntry[] {
  const terms = rawQuery.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  return entries.map((entry) => {
    const fields = [entry.title.toLocaleLowerCase(), entry.tags.join(' ').toLocaleLowerCase(), entry.summary.toLocaleLowerCase(), entry.text.toLocaleLowerCase()];
    const score = terms.reduce((sum, term) => sum + (fields[0].includes(term) ? 12 : 0) + (fields[1].includes(term) ? 8 : 0) + (fields[2].includes(term) ? 4 : 0) + (fields[3].includes(term) ? 1 : 0), 0);
    return { entry, score };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score || b.entry.date.localeCompare(a.entry.date)).map((item) => item.entry);
}

function updateDocumentMetadata(path: string, article?: PublicArticlePayload) {
  const summary = article ?? (path.startsWith('/blog/') ? data.posts.find((post) => `/blog/${post.slug}` === path) : undefined);
  const title = article ? `${article.title} | +7` : titleForPath(path, data.posts);
  const description = summary?.summary || (summary && 'excerpt' in summary ? summary.excerpt : '') || ownerProfile.intro;
  document.title = title;
  setMeta('meta[name="description"]', 'name', 'description', description);
  setMeta('meta[property="og:title"]', 'property', 'og:title', title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', description);
  const canonical = `${window.location.origin}${path}`;
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.append(link); }
  link.href = canonical;
}

function setMeta(selector: string, attribute: string, name: string, content: string) {
  let element = document.querySelector<HTMLMetaElement>(selector);
  if (!element) { element = document.createElement('meta'); element.setAttribute(attribute, name); document.head.append(element); }
  element.content = content;
}

function formatDate(value: string): string {
  const match = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!match) return value;
  const [, year, month, day] = match;
  return `${year}.${month.padStart(2, '0')}.${day.padStart(2, '0')}`;
}
