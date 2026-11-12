import { data, postForSlug } from '../siteData';

import type { PublicPostSummary, PhotoEntry, PublicLabTool } from '../../../shared/types';

import { SiteLink } from '../navigation';

import { scheduleRoomIntent, cancelRoomIntent, prefetchRoom } from '../../carriageIntent';

import { Suspense, lazy } from 'react';

import { formatDate } from '../formatDate';

import { postExcerpt } from '../archive';

import { TagList } from '../components/TagList';

import { ArticleCover } from '../../ArticleCover';

import { PhotoImage } from '../components/PhotoImage';

import { labToolHref } from '../lab';

export function Home({ navigate }: { navigate: (path: string) => void }) {
  const recent = data.home.recentPostSlugs
    .map(postForSlug)
    .filter((post): post is PublicPostSummary => Boolean(post));
  const [lead, ...supporting] = recent;
  const photos = data.home.photoIds
    .map((id) => data.photos.find((photo) => photo.id === id))
    .filter((photo): photo is PhotoEntry => Boolean(photo));
  const tools = data.home.labToolIds
    .map((id) => data.labTools.find((tool) => tool.id === id))
    .filter((tool): tool is PublicLabTool => Boolean(tool));

  return (
    <section className="page page-home">
      <header className="home-editorial-header">
        <div className="home-introduction">
          <p className="eyebrow">plusplus7 / Personal Archive</p>
          <h1>我是加七</h1>
          <p>I'm plusplus7</p>
          <p className="home-intro-note">技术笔记、旅行见闻，和镜头里的日常。</p>
          <SiteLink className="text-link" href="/about" navigate={navigate}>
            认识加七 →
          </SiteLink>
        </div>
        {data.home.heroImage && (
          <SiteLink
            className="home-carriage-entry"
            onPointerEnter={scheduleRoomIntent}
            onPointerLeave={cancelRoomIntent}
            onFocus={prefetchRoom}
            aria-label="进入加七的旅行车厢"
            href="/lab/carriage"
            navigate={navigate}
          >
            <picture>
              {data.home.heroImage.sources.map((source) => (
                <source
                  key={source.format}
                  type={`image/${source.format}`}
                  srcSet={source.srcSet}
                  sizes={data.home.heroImage?.sizes}
                />
              ))}
              <img
                src={data.home.heroImage.src}
                width={data.home.heroImage.width}
                height={data.home.heroImage.height}
                alt=""
                loading="eager"
                fetchPriority="high"
              />
            </picture>
            <Suspense fallback={null}>
              <HomeCarriageMotion />
            </Suspense>
            <span className="home-carriage-invitation" aria-hidden="true">
              <span>点击进入车厢</span>
              <span className="home-carriage-invitation-arrow">⟶</span>
            </span>
          </SiteLink>
        )}
      </header>
      <dl className="home-stats" aria-label="公开归档统计">
        <div>
          <dt>文章</dt>
          <dd>{data.home.stats.posts}</dd>
        </div>
        <div>
          <dt>标签</dt>
          <dd>{data.home.stats.tags}</dd>
        </div>
        <div>
          <dt>照片</dt>
          <dd>{data.home.stats.photos}</dd>
        </div>
        <div>
          <dt>Lab</dt>
          <dd>{data.home.stats.labTools}</dd>
        </div>
        {data.home.latestUpdate && (
          <div>
            <dt>最近更新</dt>
            <dd>{formatDate(data.home.latestUpdate)}</dd>
          </div>
        )}
      </dl>
      <section className="home-module" aria-labelledby="home-recent-title">
        <SectionHeading eyebrow="Recent Writing" id="home-recent-title" title="最近文章">
          <SiteLink className="text-link" href="/blog" navigate={navigate}>
            查看全部 →
          </SiteLink>
        </SectionHeading>
        {lead ? (
          <div className="home-writing-layout">
            <article className="home-lead-story">
              <p className="post-meta">
                {formatDate(lead.date)} · {lead.readingMinutes} 分钟
              </p>
              <SiteLink className="post-title-link" href={`/blog/${lead.slug}`} navigate={navigate}>
                {lead.title}
              </SiteLink>
              <p>{postExcerpt(lead)}</p>
              <TagList tags={lead.tags} />
              <ArticleCover cover={lead.cover} coverImage={lead.coverImage} title={lead.title} />
            </article>
            {supporting.length > 0 && (
              <div className="home-supporting-stories">
                {supporting.map((post) => (
                  <article key={post.slug}>
                    <p className="post-meta">
                      {formatDate(post.date)} · {post.readingMinutes} 分钟
                    </p>
                    <SiteLink
                      className="post-title-link"
                      href={`/blog/${post.slug}`}
                      navigate={navigate}
                    >
                      {post.title}
                    </SiteLink>
                    <p>{postExcerpt(post)}</p>
                    <ArticleCover
                      cover={post.cover}
                      coverImage={post.coverImage}
                      title={post.title}
                    />
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : (
          <HomeEmpty title="还没有公开文章" body="写作归档准备好后，会从这里开始。" />
        )}
      </section>
      <div className="home-feature-grid">
        <section className="home-module" aria-labelledby="home-photos-title">
          <SectionHeading eyebrow="Through the Lens" id="home-photos-title" title="摄影片段">
            <SiteLink className="text-link" href="/photos" navigate={navigate}>
              查看摄影 →
            </SiteLink>
          </SectionHeading>
          {photos.length ? (
            <div className="home-photo-strip">
              {photos.map((photo) => (
                <SiteLink
                  key={photo.id}
                  aria-label={`查看摄影：${photo.title}`}
                  href="/photos"
                  navigate={navigate}
                >
                  <PhotoImage photo={photo} alt="" />
                  <span>{photo.title}</span>
                </SiteLink>
              ))}
            </div>
          ) : (
            <HomeEmpty title="摄影尚未上架" body="新的影像会在这里出现。" />
          )}
        </section>
      </div>
      <p className="carriage-entry-link">
        <SiteLink href="/lab/carriage" navigate={navigate}>
          旅行车厢 · 实验：换个地方，翻翻我的收藏
        </SiteLink>
      </p>
      <section className="home-module" aria-labelledby="home-lab-title">
        <SectionHeading eyebrow="Lab Notes" id="home-lab-title" title="杂物间精选">
          <SiteLink className="text-link" href="/lab" navigate={navigate}>
            进入 Lab →
          </SiteLink>
        </SectionHeading>
        {tools.length ? (
          <div className="home-lab-index">
            {tools.map((tool, index) => (
              <SiteLink key={tool.id} href={labToolHref(tool)} navigate={navigate}>
                <span className="lab-index-number">{String(index + 1).padStart(2, '0')}</span>
                <span>
                  <strong>{tool.name}</strong>
                  <small>{tool.description || '打开项目'}</small>
                </span>
                <span aria-hidden="true">↗</span>
              </SiteLink>
            ))}
          </div>
        ) : (
          <HomeEmpty title="Lab 正在整理" body="工具和小实验准备好后会陈列在这里。" />
        )}
      </section>
      <p className="carriage-entry-link">
        <SiteLink href="/lab/reading-radio" navigate={navigate}>
          沿途阅读电台 · 实验：为自己调一段旅程
        </SiteLink>
      </p>
      <nav className="home-archive-nav" aria-label="归档入口">
        <SiteLink href="/blog" navigate={navigate}>
          文章归档
        </SiteLink>
        <SiteLink href="/photos" navigate={navigate}>
          摄影归档
        </SiteLink>
        <SiteLink href="/about" navigate={navigate}>
          关于我
        </SiteLink>
      </nav>
    </section>
  );
}

export function SectionHeading({
  children,
  eyebrow,
  id,
  title,
}: {
  children?: React.ReactNode;
  eyebrow?: string;
  id: string;
  title: string;
}) {
  return (
    <div className="home-module-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2 id={id}>{title}</h2>
      </div>
      {children}
    </div>
  );
}

export function HomeEmpty({ title, body }: { title: string; body: string }) {
  return (
    <div className="home-empty">
      <strong>{title}</strong>
      <p>{body}</p>
    </div>
  );
}

export const HomeCarriageMotion = lazy(() =>
  import('../../HomeCarriageMotion').catch(() => ({ default: () => <></> })),
);
