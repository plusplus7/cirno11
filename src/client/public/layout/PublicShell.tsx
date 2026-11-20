import type { Navigate } from '../navigation';

import { useMemo } from 'react';

import { getTagCounts } from '../archive';

import { data } from '../siteData';

import { shouldShowArchiveRail } from '../../publicRouting';

import { SiteLink } from '../navigation';

import { headerAvatar, ownerProfile, publicNav } from '../profile';

import { isActivePath } from '../navigationState';

import type { FriendLink } from '../../../shared/types';

export function PublicShell({
  children,
  path,
  navigate,
}: {
  children: React.ReactNode;
  path: string;
  navigate: Navigate;
}) {
  const friendLinks = data.friendLinks ?? [];
  const isHome = path === '/';
  const showArchiveRail = shouldShowArchiveRail(path);
  const isReading = path.startsWith('/blog/');
  const tagCount = useMemo(
    () => (showArchiveRail ? Object.keys(getTagCounts(data.posts)).length : 0),
    [showArchiveRail],
  );

  return (
    <div className="site-frame">
      <a className="skip-link" href="#page-content">
        跳转到内容
      </a>
      <header className="site-header">
        <SiteLink className="brand-mark" href="/" navigate={navigate}>
          <img className="brand-avatar" src={headerAvatar} alt="" width={28} height={28} />
          {ownerProfile.head}
        </SiteLink>
        <nav className="site-nav" aria-label="Public navigation">
          {publicNav.map((item) => {
            const active = isActivePath(path, item.path);
            return (
              <SiteLink
                aria-current={active ? 'page' : undefined}
                className={active ? 'active' : ''}
                href={item.path}
                key={item.path}
                navigate={navigate}
              >
                {item.label}
              </SiteLink>
            );
          })}
          <a href="/atom.xml">RSS 订阅</a>
        </nav>
      </header>
      <div
        className={`archive-layout ${isHome ? 'home-shell' : ''} ${isReading ? 'reading-shell' : ''} ${path === '/photos' ? 'photos-shell' : ''}`}
      >
        <div className="content-stage" id="page-content" tabIndex={-1}>
          {children}
        </div>
        {showArchiveRail && (
          <aside className="archive-aside" aria-label="Archive profile">
            <div className="profile-card">
              <h2>{ownerProfile.name}</h2>
              <p>{ownerProfile.intro}</p>
              <div className="profile-links">
                {ownerProfile.links.map((link) => (
                  <SiteLink href={link.path} key={link.path} navigate={navigate}>
                    {link.label}
                  </SiteLink>
                ))}
              </div>
            </div>
            <div className="aside-block">
              <dl className="stat-list">
                <div>
                  <dt>文章</dt>
                  <dd>{data.posts.length}</dd>
                </div>
                <div>
                  <dt>标签</dt>
                  <dd>{tagCount}</dd>
                </div>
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

export function FriendLinksAside({ links }: { links: FriendLink[] }) {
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

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <span>
        <a href="https://beian.miit.gov.cn/" target="_blank" rel="noreferrer">
          蜀ICP备15023168号-1
        </a>
      </span>
      <span>© Copyright 2014 - 2026 plusplus7.com</span>
      <span>Designer & Author: plusplus7</span>
      <span>ECS & Azure</span>
      <span className="feed-subscription">
        <a href="/atom.xml">RSS 订阅</a>
      </span>
    </footer>
  );
}
