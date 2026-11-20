import './styles/app.css';
import { useState, useEffect, useLayoutEffect, Suspense, lazy } from 'react';
import type { ComponentType } from 'react';
import { PublicShell } from './public/layout/PublicShell';
import type { Navigate } from './public/navigation';
import { Home } from './public/pages/Home';
import { BlogList } from './public/pages/BlogList';
import { About } from './public/pages/About';
import { NotFound } from './public/pages/NotFound';
import { Guestbook } from './guestbook/GuestbookEntry';
import { updateDocumentMetadata } from './public/documentMetadata';
import { data } from './public/siteData';
import { decodePublicPathSegment, normalizePublicPath } from './publicRouting';

const BlogDetail = lazy(() =>
  import('./public/pages/BlogDetail')
    .then((module) => ({ default: module.BlogDetail }))
    .catch(() => ({
      default: () => (
        <section className="page" role="alert">
          文章暂时未能打开。<button onClick={() => window.location.reload()}>重试</button>
        </section>
      ),
    })),
);

const Lab = lazy(() =>
  import('./public/pages/Lab').catch(() => ({
    default: () => (
      <section role="alert">
        杂物间暂时未能打开。<button onClick={() => window.location.reload()}>重试</button>
      </section>
    ),
  })),
);

const Photos = lazy(() =>
  import('./public/pages/Photos')
    .then((module) => ({ default: module.Photos }))
    .catch(() => ({
      default: () => (
        <section role="alert">
          摄影暂时未能打开。<button onClick={() => window.location.reload()}>重试</button>
        </section>
      ),
    })),
);

export function App() {
  const [locationKey, setLocationKey] = useState(route);
  const url = new URL(locationKey, window.location.origin);
  const path = normalizePublicPath(url.pathname);
  const blogSlug = path.startsWith('/blog/') ? decodePublicPathSegment(path.slice(6)) : undefined;

  useEffect(() => {
    const onPop = () => setLocationKey(route());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate: Navigate = (nextPath, { state = {}, replace = false } = {}) => {
    if (replace) window.history.replaceState(state, '', nextPath);
    else window.history.pushState(state, '', nextPath);
    setLocationKey(route());
  };

  useEffect(() => updateDocumentMetadata(path), [path]);
  useLayoutEffect(() => {
    const article = document.querySelector<HTMLElement>('[data-prerendered-article]');
    if (article && article.dataset.articleSlug !== blogSlug) article.remove();
  }, [blogSlug]);

  if (path === adminRoute) {
    return (
      <main className="admin-app">
        <AdminRoute />
      </main>
    );
  }

  if (path === '/lab/reading-radio')
    return (
      <Suspense fallback={<a href="/">正在调谐电台 · 返回博客</a>}>
        <ReadingRadio />
      </Suspense>
    );

  if (path === '/lab/carriage')
    return (
      <main className="public-app carriage-app">
        <Suspense fallback={<a href="/blog">正在打开车厢 · 返回博客</a>}>
          <CarriageEntry data={data} />
        </Suspense>
      </main>
    );

  const labId = path.startsWith('/lab/') ? decodePublicPathSegment(path.slice(5)) : undefined;

  return (
    <main className="public-app">
      <PublicShell path={path} navigate={navigate}>
        {path.startsWith('/blog/') ? (
          blogSlug === undefined ? (
            <NotFound navigate={navigate} />
          ) : (
            <Suspense fallback={<p role="status">正在打开文章…</p>}>
              <BlogDetail key={blogSlug} slug={blogSlug} navigate={navigate} />
            </Suspense>
          )
        ) : path === '/blog' ? (
          <BlogList navigate={navigate} />
        ) : path === '/guestbook' ? (
          <Suspense fallback={<p role="status">正在读取留言区…</p>}>
            <Guestbook key={locationKey} />
          </Suspense>
        ) : path === '/photos' ? (
          <Suspense fallback={<p role="status">正在加载摄影…</p>}>
            <Photos selectedId={url.searchParams.get('photo')} navigate={navigate} />
          </Suspense>
        ) : path === '/lab' || path.startsWith('/lab/') ? (
          path !== '/lab' && labId === undefined ? (
            <NotFound navigate={navigate} />
          ) : (
            <Suspense fallback={<p role="status">正在打开杂物间…</p>}>
              <Lab id={labId} navigate={navigate} />
            </Suspense>
          )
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

function route(): string {
  return `${window.location.pathname}${window.location.search}`;
}

function AdminRoute() {
  const [attempt, setAttempt] = useState(0);
  const [Component, setComponent] = useState<ComponentType>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    void import('./admin/AdminApp')
      .then((module) => {
        if (active) setComponent(() => module.default);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  if (failed)
    return (
      <div className="admin-route-state" role="alert">
        <p>后台资源加载失败。</p>
        <button onClick={() => setAttempt((value) => value + 1)}>重试</button>
      </div>
    );
  if (!Component)
    return (
      <div className="admin-route-state" role="status">
        正在加载后台工作区…
      </div>
    );
  return <Component />;
}

const ReadingRadio = lazy(() =>
  import('./reading-radio/ReadingRadio').catch(() => ({
    default: () => (
      <section role="alert">
        <h1>电台暂未接通</h1>
        <button onClick={() => window.location.reload()}>重新接收</button>
        <a href="/">回到博客</a>
      </section>
    ),
  })),
);

const CarriageEntry = lazy(() =>
  import('./CarriageEntry').catch(() => ({
    default: () => (
      <section role="alert" style={{ padding: 24 }}>
        <h1>车厢暂时未能打开</h1>
        <button onClick={() => window.location.reload()}>重试</button>{' '}
        <a href="/blog">前往旧博客</a>
      </section>
    ),
  })),
);

const adminRoute = '/plusplus7_admin_portal';
