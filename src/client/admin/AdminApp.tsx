import CaelorisManager from './caeloris/CaelorisManager';
import { useMarkdownPreview } from './posts/useMarkdownPreview';
import '../styles/admin.css';
import { useState, useCallback, useEffect } from 'react';
import type { BlogPost, AboutContent, PublishOverview, SiteData } from '../../shared/types';
import { CarriageMapManager } from '../CarriageMapManager';
import GuestbookAdmin from '../guestbook/GuestbookAdmin';
import { TrafficDiagnosticsPanel } from '../TrafficDiagnostics';
import { api } from '../api';
import siteData from '../generated/site-data.json';
import { JsonManager } from './components/JsonManager';
import { FriendLinkManager } from './friends/FriendLinkManager';
import { LabManager } from './lab/LabManager';
import { PhotoManager } from './photos/PhotoManager';
import { emptyPost, withMeta } from './posts/model';
import { PostsWorkspace } from './posts/PostsWorkspace';
import { publishStateLabel } from './publish/model';
import { useAdminContent } from './useAdminContent';
import { ContentLoadStatus } from './components/ContentLoadStatus';

const data = siteData as unknown as SiteData;

type AdminTab =
  | 'caeloris'
  | 'posts'
  | 'photos'
  | 'about'
  | 'lab'
  | 'friends'
  | 'map'
  | 'publish'
  | 'traffic'
  | 'guestbook';

type ToastMessage = { id: number; text: string };

const adminTabs: { id: AdminTab; label: string }[] = [
  { id: 'posts', label: '文章' },
  { id: 'photos', label: '摄影' },
  { id: 'about', label: '关于我' },
  { id: 'caeloris', label: 'Caeloris' },
  { id: 'lab', label: '杂物间' },
  { id: 'friends', label: '友情链接' },
  { id: 'map', label: '旅行地图' },
  { id: 'publish', label: '发布' },
  { id: 'guestbook', label: '留言管理' },
  { id: 'traffic', label: '访问诊断' },
];

export function Admin() {
  const [authenticated, setAuthenticated] = useState(false);
  const expireAdminSession = useCallback(() => setAuthenticated(false), []);
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const photos = useAdminContent(authenticated, api.photos);
  const lab = useAdminContent(authenticated, api.lab);
  const friendLinks = useAdminContent(authenticated, api.friendLinks);
  const [about, setAbout] = useState<AboutContent>(data.about);
  const [status, setStatus] = useState('idle');
  const [publishOverview, setPublishOverview] = useState<PublishOverview>();
  const [activeTab, setActiveTab] = useState<AdminTab>('posts');
  const [toast, setToast] = useState<ToastMessage | undefined>();
  const [operationError, setOperationError] = useState('');

  const [draft, setDraft] = useState<BlogPost>(emptyPost());
  const { preview, previewState } = useMarkdownPreview(draft.body, authenticated, true);
  const [originalSlug, setOriginalSlug] = useState<string>();
  const [savedDraft, setSavedDraft] = useState(() => JSON.stringify(emptyPost()));

  const [postLibraryVisible, setPostLibraryVisible] = useState(true);

  const draftDirty = JSON.stringify(draft) !== savedDraft;
  useEffect(() => {
    if (!draftDirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draftDirty]);

  function canDiscardDraft() {
    return !draftDirty || window.confirm('文章有尚未保存的修改，确定要放弃吗？');
  }
  async function saveDraft(published: boolean) {
    setOperationError('');
    try {
      const candidate = withMeta(draft, { published });
      const post = await api.savePost(candidate, originalSlug);
      setPosts([
        post,
        ...posts.filter(
          (item) =>
            item.frontmatter.slug !== originalSlug &&
            item.frontmatter.slug !== post.frontmatter.slug,
        ),
      ]);
      selectDraft(post);
      showToast(published ? '文章已保存并发布' : '草稿已保存');
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : String(error));
    }
  }
  function selectDraft(post: BlogPost) {
    setDraft(post);
    setOriginalSlug(post.frontmatter.slug);
    setSavedDraft(JSON.stringify(post));
  }
  const editor = {
    draft,
    preview,
    previewState,
    postLibraryVisible,
    saveDraft,
    toggleLibrary: () => setPostLibraryVisible((visible) => !visible),
    editMeta: (patch: Partial<BlogPost['frontmatter']>) => setDraft(withMeta(draft, patch)),
    editBody: (body: string) => setDraft({ ...draft, body }),
    loadDraft: (post: BlogPost) => {
      if (!canDiscardDraft()) return;
      selectDraft(post);
      setOperationError('');
    },
    deletePost: (slug: string) =>
      api
        .deletePost(slug)
        .then(() => setPosts(posts.filter((post) => post.frontmatter.slug !== slug))),
  };

  useEffect(() => {
    void api
      .session()
      .then((session) => setAuthenticated(session.authenticated))
      .catch(() => setAuthenticated(false));
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    let reportedError = false;
    const reportError = (error: Error) => {
      if (!active || reportedError) return;
      reportedError = true;
      setOperationError(`后台内容加载失败：${error.message}`);
    };
    void api
      .posts()
      .then((nextPosts) => {
        if (active) setPosts(nextPosts);
      })
      .catch(reportError);
    void Promise.all([api.about(), api.publishStatus()])
      .then(([nextAbout, job]) => {
        if (!active) return;
        setAbout(nextAbout);
        setStatus(job.state);
      })
      .catch(reportError);
    return () => {
      active = false;
    };
  }, [authenticated]);

  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;
    const refresh = () =>
      void api
        .releases()
        .then((overview) => {
          if (cancelled) return;
          setPublishOverview(overview);
          setStatus(overview.job.state);
        })
        .catch((error: Error) => {
          if (!cancelled) setOperationError(error.message);
        });
    refresh();
    if (status !== 'pending')
      return () => {
        cancelled = true;
      };
    const interval = window.setInterval(refresh, 1500);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [authenticated, status]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(undefined), 2600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  function showToast(text: string) {
    setToast({ id: Date.now(), text });
  }

  if (!authenticated) {
    return (
      <section className="admin-login">
        <div className="login-card">
          <p className="eyebrow">内容后台</p>
          <h1>内容后台</h1>
          <p>登录后可以编辑文章、摄影、关于我、杂物间入口，并发布静态站点。</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setLoginError('');
              void api
                .login(password)
                .then(() => {
                  setAuthenticated(true);
                  setPassword('');
                })
                .catch(() => {
                  setLoginError('密码错误，请重新输入。');
                });
            }}
          >
            <label>
              <span>管理密码</span>
              <input
                aria-describedby={loginError ? 'admin-login-error' : undefined}
                aria-invalid={loginError ? 'true' : undefined}
                type="password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (loginError) setLoginError('');
                }}
                placeholder="请输入管理密码"
              />
            </label>
            {loginError && (
              <p className="form-error" id="admin-login-error">
                {loginError}
              </p>
            )}
            <button className="primary-action">登录</button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="admin-workspace">
      {toast && (
        <div className="admin-toast" role="status" aria-live="polite" key={toast.id}>
          {toast.text}
        </div>
      )}
      <header className="admin-header">
        <div>
          <p className="eyebrow">内容后台</p>
          <h1>内容管理</h1>
          <p>管理公开站点的内容、媒体和发布状态。</p>
        </div>
        <div className="admin-header-actions">
          <button
            type="button"
            onClick={() => {
              window.location.href = '/';
            }}
          >
            回到博客主页
          </button>
          <button
            type="button"
            onClick={() => {
              if (!canDiscardDraft()) return;
              void api
                .logout()
                .then(() => {
                  setAuthenticated(false);
                  setDraft(emptyPost());
                  setOriginalSlug(undefined);
                })
                .catch((error: Error) => setOperationError(error.message));
            }}
          >
            退出登录
          </button>
          <div className={`status-pill status-${status}`}>
            发布状态：{publishStateLabel(status)}
          </div>
        </div>
      </header>
      {operationError && (
        <p className="admin-operation-error" role="alert">
          {operationError}
        </p>
      )}

      <nav className="admin-tabs" aria-label="后台模块">
        {adminTabs.map((tab) => (
          <button
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? 'active' : ''}
            key={tab.id}
            onClick={() => {
              if (activeTab !== 'posts' || tab.id === 'posts' || canDiscardDraft())
                setActiveTab(tab.id);
            }}
            role="tab"
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab === 'caeloris' && <CaelorisManager />}
      {activeTab === 'posts' && <PostsWorkspace editor={editor} posts={posts} />}

      {activeTab === 'photos' && (
        <div className="admin-tab-panel" role="tabpanel">
          {photos.data ? (
            <PhotoManager photos={photos.data} setPhotos={photos.setData} onSuccess={showToast} />
          ) : (
            <ContentLoadStatus label="摄影列表" error={photos.error} retry={photos.retry} />
          )}
        </div>
      )}

      <div hidden={activeTab !== 'map'}>
        <CarriageMapManager posts={posts} photos={photos.data ?? []} />
      </div>
      {activeTab === 'guestbook' && <GuestbookAdmin onSessionExpired={expireAdminSession} />}
      {activeTab === 'traffic' && <TrafficDiagnosticsPanel onSessionExpired={expireAdminSession} />}

      {activeTab === 'about' && (
        <div className="admin-tab-panel" role="tabpanel">
          <JsonManager
            title="关于我内容"
            value={about}
            onSave={(value) => api.saveAbout(value).then(setAbout)}
            onSuccess={() => showToast('关于我内容已保存')}
          />
        </div>
      )}

      {activeTab === 'lab' && (
        <div className="admin-tab-panel" role="tabpanel">
          {lab.data ? (
            <LabManager catalog={lab.data} setCatalog={lab.setData} onSuccess={showToast} />
          ) : (
            <ContentLoadStatus label="杂物间入口" error={lab.error} retry={lab.retry} />
          )}
        </div>
      )}

      {activeTab === 'friends' && (
        <div className="admin-tab-panel" role="tabpanel">
          {friendLinks.data ? (
            <FriendLinkManager
              links={friendLinks.data}
              setLinks={friendLinks.setData}
              onSuccess={showToast}
            />
          ) : (
            <ContentLoadStatus
              label="友情链接"
              error={friendLinks.error}
              retry={friendLinks.retry}
            />
          )}
        </div>
      )}

      {activeTab === 'publish' && (
        <div className="admin-tab-panel" role="tabpanel">
          <section className="admin-panel publish-panel">
            <div>
              <p className="eyebrow">发布流程</p>
              <h2>静态发布</h2>
              <p>
                当前状态：<strong>{publishStateLabel(status)}</strong>
              </p>
            </div>
            <button
              className="primary-action"
              type="button"
              onClick={() =>
                void api
                  .publish()
                  .then((job) => {
                    setStatus(job.state);
                    showToast('发布任务已启动');
                  })
                  .catch((error: Error) => setOperationError(error.message))
              }
              disabled={status === 'pending'}
            >
              开始构建公开站点
            </button>
            {publishOverview?.activeReleaseId && (
              <p>
                当前版本：<code>{publishOverview.activeReleaseId}</code>
              </p>
            )}
            {publishOverview?.job.log && (
              <pre className="publish-log">{publishOverview.job.log}</pre>
            )}
            {publishOverview && publishOverview.releases.length > 0 && (
              <div className="release-list">
                <h3>最近版本</h3>
                {publishOverview.releases.map((release) => (
                  <div className="release-row" key={release.id}>
                    <span>
                      <strong>{release.id}</strong>
                      {release.active ? ' / 当前' : ''}
                    </span>
                    {!release.active && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!window.confirm(`确定回滚到 ${release.id}？`)) return;
                          void api
                            .rollback(release.id)
                            .then((overview) => {
                              setPublishOverview(overview);
                              setStatus(overview.job.state);
                              showToast('回滚完成');
                            })
                            .catch((error: Error) => setOperationError(error.message));
                        }}
                      >
                        回滚
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

export default Admin;
