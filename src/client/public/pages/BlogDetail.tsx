import { data, postForSlug } from '../siteData';

import { useState, useEffect, useLayoutEffect, Suspense, lazy } from 'react';

import type { PublicArticlePayload, PublicPostSummary } from '../../../shared/types';

import { articleHeaderSummary } from '../../../shared/articlePresentation';

import { loadArticlePayload } from '../../publicRouting';

import { updateDocumentMetadata } from '../documentMetadata';

import { EmptyState } from '../components/EmptyState';

import { SiteLink } from '../navigation';

import { formatDate } from '../formatDate';

import { TagList } from '../components/TagList';

import { ArticleCover } from '../../ArticleCover';

import { Guestbook } from '../../guestbook/GuestbookEntry';

export function BlogDetail({ slug, navigate }: { slug: string; navigate: (path: string) => void }) {
  const summary = postForSlug(slug);
  const [post, setPost] = useState<PublicArticlePayload>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setFailed(false);
    if (!summary) return;
    let active = true;
    void loadArticlePayload(slug)
      .then((payload) => {
        if (!active) return;
        if (payload.slug !== slug) throw new Error('Article payload does not match the route');
        setPost(payload);
        updateDocumentMetadata(`/blog/${slug}`, payload);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [slug, summary, attempt]);
  const prerendered =
    typeof document === 'undefined'
      ? undefined
      : document.querySelector<HTMLElement>('[data-prerendered-article]');
  const hasMatchingPrerender = prerendered?.dataset.articleSlug === slug;
  useLayoutEffect(() => {
    if (post) document.querySelector('[data-prerendered-article]')?.remove();
  }, [post]);
  if (!summary) {
    return (
      <section className="page">
        <EmptyState
          title="Post not found"
          body="这篇文章不在当前公开归档中。"
          actionLabel="返回文章列表"
          actionHref="/blog"
          navigate={navigate}
        />
      </section>
    );
  }
  if (failed)
    return hasMatchingPrerender ? null : (
      <section className="page">
        <EmptyState
          title="文章加载失败"
          body="正文暂时不可用，请重试加载。"
          actionLabel="重试"
          onAction={() => setAttempt((value) => value + 1)}
          role="alert"
        />
      </section>
    );
  if (!post)
    return hasMatchingPrerender ? null : (
      <section className="page">
        <EmptyState title="正在加载文章" body="正在读取这篇文章的独立内容包。" role="status" />
      </section>
    );
  const headerSummary = articleHeaderSummary(post);
  const related = post.relatedSlugs
    .map(postForSlug)
    .filter((item): item is PublicPostSummary => Boolean(item));

  return (
    <article className="article page">
      <SiteLink className="back-link" href="/blog" navigate={navigate}>
        ← 返回文章列表
      </SiteLink>
      <header className="article-header">
        <p className="eyebrow">{formatDate(post.date)}</p>
        <h1>{post.title}</h1>
        {headerSummary && <p className="article-summary">{headerSummary}</p>}
        <TagList tags={post.tags} />
        <ArticleCover cover={post.cover} coverImage={post.coverImage} title={post.title} priority />
      </header>
      <Suspense fallback={<ArticleBody post={post} />}>
        <ArticleReadingExperience post={post} />
      </Suspense>
      <Suspense fallback={<p role="status">正在读取留言区…</p>}>
        <Guestbook key={slug} articleKey={slug} />
      </Suspense>
      <nav className="article-navigation" aria-label="文章导航">
        {post.previousSlug && (
          <SiteLink href={`/blog/${post.previousSlug}`} navigate={navigate}>
            ← 上一篇
          </SiteLink>
        )}
        {post.nextSlug && (
          <SiteLink href={`/blog/${post.nextSlug}`} navigate={navigate}>
            下一篇 →
          </SiteLink>
        )}
      </nav>
      {related.length > 0 && (
        <aside className="related-posts">
          <h2>相关文章</h2>
          {related.map((item) => (
            <SiteLink
              className="text-link"
              href={`/blog/${item.slug}`}
              key={item.slug}
              navigate={navigate}
            >
              {item.title}
            </SiteLink>
          ))}
        </aside>
      )}
    </article>
  );
}

function ArticleBody({ post }: { post: PublicArticlePayload }) {
  return <div className="article-body" dangerouslySetInnerHTML={{ __html: post.html }} />;
}

const ArticleReadingExperience = lazy(() =>
  import('../../ArticleReadingExperience')
    .then((module) => ({ default: module.ArticleReadingExperience }))
    .catch(() => ({ default: ArticleBody })),
);
