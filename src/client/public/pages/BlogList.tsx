import {
  parseBlogFilters,
  blogSearchStatus,
  filterPublicPosts,
  updateBlogFilterUrl,
  highlightSegments,
} from '../../publicRouting';

import { useState, useEffect, useMemo } from 'react';

import type { SearchIndex } from '../../../shared/types';

import { getTagCounts, rankEntries, postExcerpt } from '../archive';

import { data } from '../siteData';

import { PageHeader } from '../components/PageHeader';

import { formatDate } from '../formatDate';

import { ArticleCover } from '../../ArticleCover';

import { SiteLink } from '../navigation';

import { EmptyState } from '../components/EmptyState';

export function BlogList({ navigate }: { navigate: (path: string) => void }) {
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
  const tags = useMemo(
    () =>
      filtersOpen
        ? Object.entries(getTagCounts(data.posts)).sort(([a], [b]) => a.localeCompare(b))
        : [],
    [filtersOpen],
  );
  useEffect(() => {
    if (!query || searchIndex || searchError) return;
    void fetch('/data/search-index.json')
      .then((response) => {
        if (!response.ok) throw new Error('Search index unavailable');
        return response.json() as Promise<SearchIndex>;
      })
      .then(setSearchIndex)
      .catch(() => setSearchError(true));
  }, [query, searchIndex, searchError]);
  useEffect(() => {
    setSearchDraft(query);
    if (query) setSearchOpen(true);
    setSearchError(false);
  }, [query]);
  useEffect(() => {
    if (tag || year || month) setFiltersOpen(true);
  }, [tag, year, month]);
  const searchSlugs =
    query && searchIndex
      ? new Set(rankEntries(searchIndex.entries, query).map((entry) => entry.slug))
      : undefined;
  const searchStatus = blogSearchStatus(query, Boolean(searchIndex), searchError);
  const searchLoading = searchStatus === 'loading';
  const posts =
    searchLoading || searchStatus === 'error'
      ? []
      : filterPublicPosts(data.posts, filters, searchSlugs);
  const updateFilters = (changes: Record<string, string>) => {
    navigate(updateBlogFilterUrl(window.location.search, changes));
  };

  return (
    <section className="page">
      <PageHeader
        eyebrow="Article Archive"
        title="文章"
        description="技术笔记、解题报告、旅行、游戏和生活记录。"
      />
      <div className="archive-toolbar" aria-label="文章归档工具">
        <p className="archive-result" role="status">
          {searchLoading ? '正在搜索…' : searchError ? '搜索暂不可用' : `${posts.length} 篇文章`}
        </p>
        <button
          aria-label="搜索文章"
          aria-controls="archive-search-panel"
          aria-expanded={searchOpen}
          className={searchOpen || query ? 'active' : ''}
          onClick={() => setSearchOpen((visible) => !visible)}
          type="button"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m16 16 5 5" />
          </svg>
          {query && <span className="archive-dot" />}
        </button>
        <button
          aria-label="筛选归档"
          aria-controls="archive-filter-panel"
          aria-expanded={filtersOpen}
          className={filtersOpen || tag || year ? 'active' : ''}
          onClick={() => setFiltersOpen((visible) => !visible)}
          type="button"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M3 6h18M6 12h12M9 18h6" />
          </svg>
          {(tag || year || month) && <span className="archive-dot" />}
        </button>
      </div>
      {(searchOpen || filtersOpen) && (query || tag || year || month) && (
        <div className="archive-condition-summary">
          <span>
            {[
              query && `搜索：${query}`,
              year && `${year}${month ? ` / ${month}月` : ''}`,
              tag && `#${tag}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <button
            type="button"
            onClick={() => {
              setSearchDraft('');
              navigate('/blog');
            }}
          >
            清除条件
          </button>
        </div>
      )}
      {searchOpen && (
        <form
          aria-busy={searchLoading}
          className="archive-search"
          id="archive-search-panel"
          onSubmit={(event) => {
            event.preventDefault();
            updateFilters({ q: searchDraft.trim() });
          }}
        >
          <label htmlFor="archive-search-input">搜索标题、标签和正文</label>
          <div className="archive-search-row">
            <input
              autoFocus
              id="archive-search-input"
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder="输入关键词"
            />
            <button disabled={searchLoading} type="submit">
              搜索
            </button>
            {query && (
              <button
                type="button"
                onClick={() => {
                  setSearchDraft('');
                  updateFilters({ q: '' });
                }}
              >
                清除
              </button>
            )}
          </div>
        </form>
      )}
      {filtersOpen && (
        <div className="archive-filter-panel" id="archive-filter-panel">
          <div>
            <p className="filter-label">时间</p>
            <div className="filter-bar">
              <button
                aria-pressed={!year}
                className={!year ? 'active' : ''}
                onClick={() => updateFilters({ year: '', month: '' })}
              >
                全部 <span>{data.posts.length}</span>
              </button>
              {data.archives.map((bucket) => (
                <span key={bucket.year}>
                  <button
                    aria-pressed={year === bucket.year && !month}
                    className={year === bucket.year && !month ? 'active' : ''}
                    onClick={() => updateFilters({ year: bucket.year, month: '' })}
                  >
                    {bucket.year}
                    <span>{bucket.count}</span>
                  </button>
                  {year === bucket.year &&
                    bucket.months.map((item) => (
                      <button
                        aria-pressed={month === item.month}
                        className={month === item.month ? 'active' : ''}
                        key={item.month}
                        onClick={() => updateFilters({ year: bucket.year, month: item.month })}
                      >
                        {item.month}月<span>{item.count}</span>
                      </button>
                    ))}
                </span>
              ))}
            </div>
          </div>
          <div>
            <p className="filter-label">标签</p>
            <div className="filter-bar">
              <button
                aria-pressed={!tag}
                className={!tag ? 'active' : ''}
                onClick={() => updateFilters({ tag: '' })}
              >
                全部 <span>{data.posts.length}</span>
              </button>
              {tags.map(([item, count]) => (
                <button
                  aria-pressed={tag === item}
                  className={tag === item ? 'active' : ''}
                  key={item}
                  onClick={() => updateFilters({ tag: item })}
                >
                  {item}
                  <span>{count}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div aria-busy={searchLoading} className="post-list">
        {searchLoading ? (
          <div className="search-loading" role="status">
            正在加载搜索索引…
          </div>
        ) : posts.length > 0 ? (
          posts.map((post) => (
            <article className="post-row" key={post.slug}>
              <div className="post-date">
                <time dateTime={post.date}>{formatDate(post.date)}</time>
                <span>{post.readingMinutes} 分钟阅读</span>
              </div>
              <div className="post-row-content">
                <ArticleCover cover={post.cover} coverImage={post.coverImage} title={post.title} />
                <SiteLink
                  className="post-title-link"
                  href={`/blog/${post.slug}`}
                  navigate={navigate}
                >
                  <HighlightText text={post.title} query={query} />
                </SiteLink>
                <p>
                  <HighlightText text={postExcerpt(post)} query={query} />
                </p>
                <div className="tags">
                  {post.tags.map((item) => (
                    <span key={item}>
                      <HighlightText text={item} query={query} />
                    </span>
                  ))}
                </div>
              </div>
            </article>
          ))
        ) : (
          <EmptyState
            title={searchError ? '搜索暂不可用' : '没有匹配的文章'}
            role={searchError ? 'alert' : undefined}
            body={
              searchError ? '搜索索引加载失败，请稍后重试。' : '换一个条件，或者回到完整文章列表。'
            }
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

export function HighlightText({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightSegments(text, query).map((part, index) =>
        part.match ? <mark key={`${index}-${part.text}`}>{part.text}</mark> : part.text,
      )}
    </>
  );
}
