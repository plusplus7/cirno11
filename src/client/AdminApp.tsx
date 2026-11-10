import GuestbookAdmin from './guestbook/GuestbookAdmin';
import { CarriageMapManager } from './CarriageMapManager';
import { TrafficDiagnosticsPanel } from './TrafficDiagnostics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import siteData from './generated/site-data.json';
import type { AboutContent, BlogPost, FriendLink, LabTool, PhotoEntry, PublishOverview, SiteData } from '../shared/types';
import { azureSasDaysRemaining, inspectAzureBlobSas, isAzureBlobUrl, type AzureBlobSasInfo } from '../shared/azurePhoto';
import './styles/app.css';

const data = siteData as unknown as SiteData;

type AdminTab = 'posts' | 'photos' | 'about' | 'lab' | 'friends' | 'map' | 'publish' | 'traffic' | 'guestbook';
type ToastMessage = { id: number; text: string };
type PreviewState = 'idle' | 'loading' | 'error';

const adminTabs: { id: AdminTab; label: string }[] = [
  { id: 'posts', label: '文章' },
  { id: 'photos', label: '摄影' },
  { id: 'about', label: '关于我' },
  { id: 'lab', label: '杂物间' },
  { id: 'friends', label: '友情链接' },
  { id: 'map', label: '旅行地图' },
  { id: 'publish', label: '发布' },
  { id: 'guestbook', label: '留言管理' },
  { id: 'traffic', label: '访问诊断' },
];

function publishStateLabel(state: string): string {
  const labels: Record<string, string> = {
    idle: '空闲',
    pending: '构建中',
    succeeded: '成功',
    failed: '失败',
  };
  return labels[state] ?? state;
}

function Admin() {
  const [authenticated, setAuthenticated] = useState(false);
  const expireAdminSession = useCallback(() => setAuthenticated(false), []);
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [photos, setPhotos] = useState<PhotoEntry[]>([]);
  const [tools, setTools] = useState<LabTool[]>([]);
  const [friendLinks, setFriendLinks] = useState<FriendLink[]>([]);
  const [about, setAbout] = useState<AboutContent>(data.about);
  const [draft, setDraft] = useState<BlogPost>(emptyPost());
  const [originalSlug, setOriginalSlug] = useState<string>();
  const [savedDraft, setSavedDraft] = useState(() => JSON.stringify(emptyPost()));
  const [preview, setPreview] = useState('');
  const [previewState, setPreviewState] = useState<PreviewState>('idle');
  const [status, setStatus] = useState('idle');
  const [publishOverview, setPublishOverview] = useState<PublishOverview>();
  const [activeTab, setActiveTab] = useState<AdminTab>('posts');
  const [postLibraryVisible, setPostLibraryVisible] = useState(true);
  const [toast, setToast] = useState<ToastMessage | undefined>();
  const [operationError, setOperationError] = useState('');
  const previewRequest = useRef(0);

  useEffect(() => {
    void api.session().then((session) => setAuthenticated(session.authenticated)).catch(() => setAuthenticated(false));
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    void Promise.all([api.posts(), api.photos(), api.lab(), api.friendLinks(), api.about(), api.publishStatus()]).then(([nextPosts, nextPhotos, nextTools, nextFriendLinks, nextAbout, job]) => {
      setPosts(nextPosts);
      setPhotos(nextPhotos);
      setTools(nextTools);
      setFriendLinks(nextFriendLinks);
      setAbout(nextAbout);
      setStatus(job.state);
    }).catch((error: Error) => setOperationError(`后台内容加载失败：${error.message}`));
  }, [authenticated]);

  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;
    const refresh = () => void api.releases().then((overview) => {
      if (cancelled) return;
      setPublishOverview(overview);
      setStatus(overview.job.state);
    }).catch((error: Error) => { if (!cancelled) setOperationError(error.message); });
    refresh();
    if (status !== 'pending') return () => { cancelled = true; };
    const interval = window.setInterval(refresh, 1500);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [authenticated, status]);

  const draftDirty = JSON.stringify(draft) !== savedDraft;
  useEffect(() => {
    if (!draftDirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draftDirty]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(undefined), 2600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!authenticated) return;
    const markdown = draft.body;
    const requestId = previewRequest.current + 1;
    previewRequest.current = requestId;

    if (!markdown.trim()) {
      setPreview('');
      setPreviewState('idle');
      return;
    }

    setPreviewState('loading');
    const timeout = window.setTimeout(() => {
      void api.preview(markdown).then((result) => {
        if (previewRequest.current !== requestId) return;
        setPreview(result.html);
        setPreviewState('idle');
      }).catch(() => {
        if (previewRequest.current !== requestId) return;
        setPreviewState('error');
      });
    }, 400);

    return () => window.clearTimeout(timeout);
  }, [authenticated, draft.body]);

  function showToast(text: string) {
    setToast({ id: Date.now(), text });
  }

  function canDiscardDraft() {
    return !draftDirty || window.confirm('文章有尚未保存的修改，确定要放弃吗？');
  }

  async function saveDraft(published: boolean) {
    setOperationError('');
    try {
      const candidate = withMeta(draft, { published });
      const post = await api.savePost(candidate, originalSlug);
      setPosts([post, ...posts.filter((item) => item.frontmatter.slug !== originalSlug && item.frontmatter.slug !== post.frontmatter.slug)]);
      setDraft(post);
      setOriginalSlug(post.frontmatter.slug);
      setSavedDraft(JSON.stringify(post));
      showToast(published ? '文章已保存并发布' : '草稿已保存');
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : String(error));
    }
  }

  if (!authenticated) {
    return (
      <section className="admin-login">
        <div className="login-card">
          <p className="eyebrow">内容后台</p>
          <h1>内容后台</h1>
          <p>登录后可以编辑文章、摄影、关于我、杂物间入口，并发布静态站点。</p>
          <form onSubmit={(event) => {
            event.preventDefault();
            setLoginError('');
            void api.login(password).then(() => {
              setAuthenticated(true);
              setPassword('');
            }).catch(() => {
              setLoginError('密码错误，请重新输入。');
            });
          }}>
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
            {loginError && <p className="form-error" id="admin-login-error">{loginError}</p>}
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
          <button type="button" onClick={() => { window.location.href = '/'; }}>回到博客主页</button>
          <button type="button" onClick={() => {
            if (!canDiscardDraft()) return;
            void api.logout().then(() => { setAuthenticated(false); setDraft(emptyPost()); setOriginalSlug(undefined); }).catch((error: Error) => setOperationError(error.message));
          }}>退出登录</button>
          <div className={`status-pill status-${status}`}>发布状态：{publishStateLabel(status)}</div>
        </div>
      </header>
      {operationError && <p className="admin-operation-error" role="alert">{operationError}</p>}

      <nav className="admin-tabs" aria-label="后台模块">
        {adminTabs.map((tab) => (
          <button
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? 'active' : ''}
            key={tab.id}
            onClick={() => { if (activeTab !== 'posts' || tab.id === 'posts' || canDiscardDraft()) setActiveTab(tab.id); }}
            role="tab"
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab === 'posts' && (
        <div className={`admin-tab-panel post-workspace ${postLibraryVisible ? '' : 'library-hidden'}`} role="tabpanel">
          <section className="admin-panel post-editor">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Markdown 编辑</p>
                <h2>文章编辑</h2>
              </div>
              <div className="panel-actions">
                <span>{draft.frontmatter.published ? '已发布' : '草稿'}</span>
                <button type="button" onClick={() => setPostLibraryVisible((visible) => !visible)}>
                  {postLibraryVisible ? '隐藏文章库' : `显示文章库 (${posts.length})`}
                </button>
              </div>
            </div>
            <div className="field-grid">
              <label>
                <span>标题</span>
                <input value={draft.frontmatter.title} onChange={(event) => setDraft(withMeta(draft, { title: event.target.value }))} placeholder="文章标题" />
              </label>
              <label>
                <span>标识</span>
                <input value={draft.frontmatter.slug} onChange={(event) => setDraft(withMeta(draft, { slug: event.target.value }))} placeholder="url-slug" />
              </label>
              <label>
                <span>日期</span>
                <input value={draft.frontmatter.date} onChange={(event) => setDraft(withMeta(draft, { date: event.target.value }))} placeholder="YYYY-MM-DD" />
              </label>
              <label>
                <span>标签</span>
                <input value={draft.frontmatter.tags.join(', ')} onChange={(event) => setDraft(withMeta(draft, { tags: event.target.value.split(',').map((item) => item.trim()).filter(Boolean) }))} placeholder="安全, 生活" />
              </label>
              <label>
                <span>摘要</span>
                <textarea value={draft.frontmatter.summary ?? ''} onChange={(event) => setDraft(withMeta(draft, { summary: event.target.value }))} placeholder="用于列表、搜索和 SEO 的文章摘要" />
              </label>
              <label>
                <span>封面 URL</span>
                <input value={draft.frontmatter.cover ?? ''} onChange={(event) => setDraft(withMeta(draft, { cover: event.target.value }))} placeholder="/media/covers/example.jpg" />
              </label>
            </div>
            <label>
              <span>正文 Markdown</span>
              <textarea className="markdown-input" value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} />
            </label>
            <div className="action-bar">
              <button type="button" onClick={() => void saveDraft(false)}>保存草稿</button>
              <button className="primary-action" type="button" onClick={() => void saveDraft(true)}>发布文章</button>
            </div>
          </section>

          <section className="admin-panel preview-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">渲染预览</p>
                <h2>预览</h2>
              </div>
              <span>{previewState === 'loading' ? '更新中' : previewState === 'error' ? '预览失败' : '实时预览'}</span>
            </div>
            {previewState === 'error' && <p className="preview-error">预览生成失败，正文仍可继续编辑。</p>}
            <div className="preview article-body" dangerouslySetInnerHTML={{ __html: preview || '<p>输入 Markdown 后，这里会自动显示当前草稿的渲染效果。</p>' }} />
          </section>

          {postLibraryVisible && <aside className="admin-panel post-list-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">文章库</p>
                <h2>文章库</h2>
              </div>
              <div className="panel-actions">
                <span>{posts.length}</span>
                <button type="button" onClick={() => setPostLibraryVisible(false)}>隐藏</button>
              </div>
            </div>
            <div className="admin-list">
              {posts.length > 0 ? posts.map((post) => (
                <div className="admin-list-item" key={post.frontmatter.slug}>
                  <button className="load-post" type="button" onClick={() => {
                    if (!canDiscardDraft()) return;
                    setDraft(post); setOriginalSlug(post.frontmatter.slug); setSavedDraft(JSON.stringify(post)); setOperationError('');
                  }}>
                    <strong>{post.frontmatter.title || post.frontmatter.slug}</strong>
                  </button>
                  <button className="danger-action" type="button" onClick={() => void api.deletePost(post.frontmatter.slug).then(() => setPosts(posts.filter((item) => item.frontmatter.slug !== post.frontmatter.slug)))}>删除</button>
                </div>
              )) : <p className="muted">暂无文章。</p>}
            </div>
          </aside>}
        </div>
      )}

      {activeTab === 'photos' && (
        <div className="admin-tab-panel" role="tabpanel">
          <PhotoManager photos={photos} setPhotos={setPhotos} onSuccess={showToast} />
        </div>
      )}

      <div hidden={activeTab !== 'map'}><CarriageMapManager posts={posts} photos={photos}/></div>
      {activeTab === 'guestbook' && <GuestbookAdmin onSessionExpired={expireAdminSession} />}
      {activeTab === 'traffic' && <TrafficDiagnosticsPanel onSessionExpired={expireAdminSession} />}

      {activeTab === 'about' && (
        <div className="admin-tab-panel" role="tabpanel">
          <JsonManager title="关于我内容" value={about} onSave={(value) => api.saveAbout(value).then(setAbout)} onSuccess={() => showToast('关于我内容已保存')} />
        </div>
      )}

      {activeTab === 'lab' && (
        <div className="admin-tab-panel" role="tabpanel">
          <LabManager tools={tools} setTools={setTools} onSuccess={showToast} />
        </div>
      )}

      {activeTab === 'friends' && (
        <div className="admin-tab-panel" role="tabpanel">
          <FriendLinkManager links={friendLinks} setLinks={setFriendLinks} onSuccess={showToast} />
        </div>
      )}

      {activeTab === 'publish' && (
        <div className="admin-tab-panel" role="tabpanel">
          <section className="admin-panel publish-panel">
            <div>
              <p className="eyebrow">发布流程</p>
              <h2>静态发布</h2>
              <p>当前状态：<strong>{publishStateLabel(status)}</strong></p>
            </div>
            <button className="primary-action" type="button" onClick={() => void api.publish().then((job) => {
              setStatus(job.state);
              showToast('发布任务已启动');
            }).catch((error: Error) => setOperationError(error.message))} disabled={status === 'pending'}>开始构建公开站点</button>
            {publishOverview?.activeReleaseId && <p>当前版本：<code>{publishOverview.activeReleaseId}</code></p>}
            {publishOverview?.job.log && <pre className="publish-log">{publishOverview.job.log}</pre>}
            {publishOverview && publishOverview.releases.length > 0 && <div className="release-list">
              <h3>最近版本</h3>
              {publishOverview.releases.map((release) => <div className="release-row" key={release.id}>
                <span><strong>{release.id}</strong>{release.active ? ' / 当前' : ''}</span>
                {!release.active && <button type="button" onClick={() => {
                  if (!window.confirm(`确定回滚到 ${release.id}？`)) return;
                  void api.rollback(release.id).then((overview) => { setPublishOverview(overview); setStatus(overview.job.state); showToast('回滚完成'); }).catch((error: Error) => setOperationError(error.message));
                }}>回滚</button>}
              </div>)}
            </div>}
          </section>
        </div>
      )}
    </section>
  );
}

type PhotoSourceMode = 'upload' | 'azure';

function azurePhotoInfo(photo: PhotoEntry): AzureBlobSasInfo | undefined {
  if (!isAzureBlobUrl(photo.imageUrl)) return undefined;
  try {
    return inspectAzureBlobSas(photo.imageUrl);
  } catch {
    return undefined;
  }
}

function azureStatus(info: AzureBlobSasInfo): string {
  const remaining = azureSasDaysRemaining(info.expiresAt);
  if (remaining < 0) return `Azure · SAS 已过期 ${formatDate(info.expiresAt)}`;
  if (remaining <= 30) return `Azure · SAS 将于 ${formatDate(info.expiresAt)} 到期（剩余 ${remaining} 天）`;
  return `Azure · SAS 到期 ${formatDate(info.expiresAt)}`;
}

function PhotoManager({ photos, setPhotos, onSuccess }: { photos: PhotoEntry[]; setPhotos: (photos: PhotoEntry[]) => void; onSuccess: (message: string) => void }) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [published, setPublished] = useState(true);
  const [file, setFile] = useState<File | undefined>();
  const [sourceMode, setSourceMode] = useState<PhotoSourceMode>('upload');
  const [azureUrl, setAzureUrl] = useState('');
  const [editingId, setEditingId] = useState<string>();
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);

  let azurePreview: AzureBlobSasInfo | undefined;
  if (sourceMode === 'azure' && azureUrl.trim()) {
    try {
      azurePreview = inspectAzureBlobSas(azureUrl);
    } catch {
      azurePreview = undefined;
    }
  }

  function resetForm() {
    setTitle('');
    setDate(new Date().toISOString().slice(0, 10));
    setLocation('');
    setTagsText('');
    setPublished(true);
    setFile(undefined);
    setAzureUrl('');
    setEditingId(undefined);
    setSourceMode('upload');
    setFormError('');
    setFileInputKey((value) => value + 1);
  }

  async function addPhoto() {
    setFormError('');
    if (!title.trim() || !date.trim()) {
      setFormError('请填写照片标题和拍摄日期。');
      return;
    }
    if (sourceMode === 'upload' && !file) {
      setFormError('请选择要上传的图片文件。');
      return;
    }
    if (sourceMode === 'azure' && !azureUrl.trim()) {
      setFormError('请粘贴 Azure Blob SAS URL。');
      return;
    }

    setSubmitting(true);
    try {
      const tags = tagsText.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean);
      let candidate: PhotoEntry;
      if (sourceMode === 'upload') {
        const uploaded = await api.uploadPhoto(file as File);
        candidate = {
          id: uploaded.id,
          title: title.trim(),
          date,
          location: location.trim(),
          imageUrl: uploaded.url,
          thumbnailUrl: uploaded.thumbnailUrl,
          tags,
          published,
        };
      } else {
        const prepared = await api.prepareAzurePhoto(azureUrl, editingId);
        const existing = editingId ? photos.find((photo) => photo.id === editingId) : undefined;
        candidate = {
          ...(existing ?? {
            id: prepared.id,
            tags: [],
            published: true,
          }),
          id: prepared.id,
          title: title.trim(),
          date,
          location: location.trim(),
          imageUrl: prepared.imageUrl,
          thumbnailUrl: prepared.thumbnailUrl,
          tags,
          published,
        };
      }

      const next = editingId
        ? photos.map((photo) => photo.id === editingId ? candidate : photo)
        : [candidate, ...photos];
      setPhotos(await api.savePhotos(next));
      onSuccess(editingId ? 'Azure 照片链接已更新' : sourceMode === 'azure' ? 'Azure 照片已添加' : '照片已上传并保存');
      resetForm();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '照片保存失败。');
    } finally {
      setSubmitting(false);
    }
  }

  function editAzurePhoto(photo: PhotoEntry) {
    setEditingId(photo.id);
    setSourceMode('azure');
    setTitle(photo.title);
    setDate(photo.date);
    setLocation(photo.location);
    setTagsText(photo.tags.join(', '));
    setPublished(photo.published);
    setAzureUrl(photo.imageUrl);
    setFile(undefined);
    setFormError('');
  }

  async function deletePhoto(id: string) {
    setPhotos(await api.savePhotos(photos.filter((photo) => photo.id !== id)));
    if (editingId === id) resetForm();
    onSuccess('照片元数据已更新');
  }

  return (
    <section className="admin-panel media-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">媒体内容</p>
          <h2>摄影管理</h2>
        </div>
        <span>{photos.length}</span>
      </div>
      <div className="media-split">
        <div className="upload-fields">
          <div className="photo-source-switch" aria-label="照片来源">
            <button aria-pressed={sourceMode === 'upload'} disabled={Boolean(editingId)} type="button" onClick={() => { setSourceMode('upload'); setFormError(''); }}>本地上传</button>
            <button aria-pressed={sourceMode === 'azure'} type="button" onClick={() => { setSourceMode('azure'); setFormError(''); }}>Azure SAS</button>
          </div>
          {editingId && <p className="photo-source-summary">正在更新 Azure 照片 <code>{editingId}</code>。照片 ID 和其他元数据会保留。</p>}
          <label><span>照片标题</span><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="照片标题" /></label>
          <label><span>拍摄日期</span><input value={date} onChange={(event) => setDate(event.target.value)} placeholder="YYYY-MM-DD" /></label>
          <label><span>地点</span><input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="拍摄地点" /></label>
          <label><span>标签</span><input value={tagsText} onChange={(event) => setTagsText(event.target.value)} placeholder="旅行, 城市（逗号分隔）" /></label>
          <label className="check-field">
            <input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} />
            <span>公开发布</span>
          </label>
          {sourceMode === 'upload' ? (
            <label><span>图片文件</span><input key={fileInputKey} type="file" accept="image/*" onChange={(event) => setFile(event.target.files?.[0])} /></label>
          ) : (
            <>
              <label>
                <span>Azure Blob SAS URL</span>
                <textarea
                  aria-describedby="azure-photo-help"
                  aria-invalid={formError ? 'true' : undefined}
                  value={azureUrl}
                  onChange={(event) => { setAzureUrl(event.target.value); if (formError) setFormError(''); }}
                  placeholder="https://account.blob.core.windows.net/container/photo.jpg?sr=b&sp=r&spr=https&..."
                />
              </label>
              <p className="photo-source-summary" id="azure-photo-help">链接会公开给访客；仅接受 Blob 级、只读、HTTPS 且未过期的 SAS。服务器只保存 WebP 缩略图。</p>
              {azurePreview && (
                <div className="azure-photo-preview">
                  <img src={azureUrl} alt="" referrerPolicy="no-referrer" />
                  <span><strong>{azurePreview.sourceLabel}</strong><small>{azureStatus(azurePreview)}</small></span>
                </div>
              )}
            </>
          )}
          {formError && <p className="form-error" role="alert">{formError}</p>}
          <div className="action-bar">
            {editingId && <button type="button" onClick={resetForm} disabled={submitting}>取消编辑</button>}
            <button type="button" onClick={() => void addPhoto()} disabled={submitting}>
              {submitting ? '处理中…' : editingId ? '保存 Azure 链接' : sourceMode === 'azure' ? '添加 Azure 照片' : '上传照片'}
            </button>
          </div>
        </div>
        <StructuredListPanel
          title="照片元数据"
          eyebrow="结构化数据"
          count={photos.length}
          emptyText="暂无照片。上传照片或添加 Azure 链接后会显示在这里。"
        >
          {photos.map((photo) => {
            const azure = azurePhotoInfo(photo);
            return (
              <MetadataRow
                imageUrl={photo.thumbnailUrl ?? photo.imageUrl}
                key={photo.id}
                title={photo.title || photo.id}
                meta={`${formatDate(photo.date)} / ${photo.location || 'Unknown location'}`}
                detail={`${photo.published ? '已发布' : '草稿'}${azure ? ` · ${azureStatus(azure)}` : ' · 本地媒体'}`}
                onEdit={azure ? () => editAzurePhoto(photo) : undefined}
                onDelete={() => void deletePhoto(photo.id)}
              />
            );
          })}
        </StructuredListPanel>
      </div>
    </section>
  );
}

function LabManager({ tools, setTools, onSuccess }: { tools: LabTool[]; setTools: (tools: LabTool[]) => void; onSuccess: (message: string) => void }) {
  const [editingId, setEditingId] = useState<string | undefined>();
  const [name, setName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<LabTool['kind']>('external');
  const [target, setTarget] = useState('');
  const [body, setBody] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [formError, setFormError] = useState('');
  const [labPreview, setLabPreview] = useState('');
  const [labPreviewState, setLabPreviewState] = useState<PreviewState>('idle');
  const labPreviewRequest = useRef(0);

  useEffect(() => {
    if (kind !== 'page') {
      setLabPreview('');
      setLabPreviewState('idle');
      return;
    }

    const requestId = labPreviewRequest.current + 1;
    labPreviewRequest.current = requestId;

    if (!body.trim()) {
      setLabPreview('');
      setLabPreviewState('idle');
      return;
    }

    setLabPreviewState('loading');
    const timeout = window.setTimeout(() => {
      void api.preview(body).then((result) => {
        if (labPreviewRequest.current !== requestId) return;
        setLabPreview(result.html);
        setLabPreviewState('idle');
      }).catch(() => {
        if (labPreviewRequest.current !== requestId) return;
        setLabPreviewState('error');
      });
    }, 400);

    return () => window.clearTimeout(timeout);
  }, [kind, body]);

  async function save(nextTools: LabTool[], message: string) {
    setTools(await api.saveLab(nextTools));
    onSuccess(message);
  }

  function resetForm() {
    setEditingId(undefined);
    setName('');
    setImageUrl('');
    setDescription('');
    setTarget('');
    setBody('');
    setKind('external');
    setEnabled(true);
    setFormError('');
  }

  function editTool(tool: LabTool) {
    setEditingId(tool.id);
    setName(tool.name);
    setImageUrl(tool.imageUrl);
    setDescription(tool.description);
    setKind(tool.kind);
    setTarget(tool.kind === 'external' ? tool.url : tool.kind === 'internal' ? tool.route : '');
    setBody(tool.kind === 'page' ? tool.body : '');
    setEnabled(tool.enabled);
    setFormError('');
  }

  async function saveTool() {
    const cleanName = name.trim();
    const cleanImageUrl = imageUrl.trim();
    const cleanDescription = description.trim();
    const cleanTarget = target.trim();
    const cleanBody = body.trim();
    if (!cleanName || !cleanImageUrl || !cleanDescription) {
      setFormError('名称、图片 URL 和简介都需要填写。');
      return;
    }
    if (kind !== 'page' && !cleanTarget) {
      setFormError(kind === 'external' ? '请填写外部 URL。' : '请填写内部路由。');
      return;
    }
    if (kind === 'page' && !cleanBody) {
      setFormError('Markdown 页面需要填写正文。');
      return;
    }

    const id = (editingId ?? slugifyId(cleanName)) || `tool-${Date.now()}`;
    const tool: LabTool = kind === 'external'
      ? { id, name: cleanName, description: cleanDescription, imageUrl: cleanImageUrl, kind: 'external', url: cleanTarget, enabled }
      : kind === 'internal'
        ? { id, name: cleanName, description: cleanDescription, imageUrl: cleanImageUrl, kind: 'internal', route: cleanTarget, enabled }
        : { id, name: cleanName, description: cleanDescription, imageUrl: cleanImageUrl, kind: 'page', body: cleanBody, enabled };

    const nextTools = editingId
      ? tools.map((item) => item.id === editingId ? tool : item)
      : [tool, ...tools.filter((item) => item.id !== tool.id)];
    await save(nextTools, editingId ? '杂物间入口已更新' : '杂物间入口已新增');
    resetForm();
  }

  return (
    <section className="admin-panel lab-manager">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">结构化数据</p>
          <h2>杂物间入口</h2>
        </div>
        <span>{tools.length}</span>
      </div>
      <div className="metadata-workspace">
        <div className="upload-fields lab-form">
          <label><span>名称</span><input value={name} onChange={(event) => setName(event.target.value)} placeholder="工具名称" /></label>
          <label><span>图片 URL</span><input value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="/images/tool.jpg" /></label>
          <label><span>简介</span><textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="显示在标题下方的简短说明" /></label>
          <label>
            <span>类型</span>
            <select value={kind} onChange={(event) => setKind(event.target.value as LabTool['kind'])}>
              <option value="external">外部链接</option>
              <option value="internal">内部路由</option>
              <option value="page">Markdown 页面</option>
            </select>
          </label>
          {kind !== 'page' && (
            <label><span>{kind === 'external' ? '外部 URL' : '内部路由'}</span><input value={target} onChange={(event) => setTarget(event.target.value)} placeholder={kind === 'external' ? 'https://example.com' : '/tools/demo'} /></label>
          )}
          {kind === 'page' && (
            <label><span>正文 Markdown</span><textarea className="markdown-input" value={body} onChange={(event) => setBody(event.target.value)} placeholder="写下这个页面的内容" /></label>
          )}
          <label className="check-field">
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
            <span>公开显示</span>
          </label>
          {formError && <p className="form-error">{formError}</p>}
          <div className="action-bar">
            <button type="button" onClick={() => void saveTool()}>{editingId ? '保存修改' : '新增入口'}</button>
            {editingId && <button type="button" onClick={resetForm}>取消编辑</button>}
          </div>
          {kind === 'page' && (
            <div className="lab-preview-block">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">渲染预览</p>
                  <h2>页面预览</h2>
                </div>
                <span>{labPreviewState === 'loading' ? '更新中' : labPreviewState === 'error' ? '预览失败' : '实时预览'}</span>
              </div>
              {labPreviewState === 'error' && <p className="preview-error">预览生成失败，正文仍可继续编辑。</p>}
              <div className="preview article-body" dangerouslySetInnerHTML={{ __html: labPreview || '<p>输入 Markdown 后，这里会自动显示当前页面的渲染效果。</p>' }} />
            </div>
          )}
        </div>
        <StructuredListPanel
          title="入口列表"
          eyebrow="杂物间"
          count={tools.length}
          emptyText="暂无杂物间入口。"
        >
          {tools.map((tool) => (
            <MetadataRow
              imageUrl={tool.imageUrl}
              key={tool.id}
              title={tool.name}
              meta={labToolAdminTarget(tool)}
              detail={`${labToolAdminKindLabel(tool)} / ${tool.enabled ? '已启用' : '已隐藏'} / ${tool.description || '无简介'}`}
              onEdit={() => editTool(tool)}
              onDelete={() => void save(tools.filter((item) => item.id !== tool.id), '杂物间入口已删除')}
            />
          ))}
        </StructuredListPanel>
      </div>
    </section>
  );
}

function FriendLinkManager({ links, setLinks, onSuccess }: { links: FriendLink[]; setLinks: (links: FriendLink[]) => void; onSuccess: (message: string) => void }) {
  const [name, setName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [url, setUrl] = useState('');
  const [enabled, setEnabled] = useState(true);

  async function save(nextLinks: FriendLink[], message: string) {
    setLinks(await api.saveFriendLinks(nextLinks));
    onSuccess(message);
  }

  async function addLink() {
    const cleanName = name.trim();
    const cleanAvatarUrl = avatarUrl.trim();
    const cleanUrl = url.trim();
    if (!cleanName || !cleanAvatarUrl || !cleanUrl) return;
    const id = slugifyId(cleanName) || `friend-${Date.now()}`;
    const link: FriendLink = { id, name: cleanName, avatarUrl: cleanAvatarUrl, url: cleanUrl, enabled };

    await save([link, ...links.filter((item) => item.id !== link.id)], '友情链接已新增');
    setName('');
    setAvatarUrl('');
    setUrl('');
    setEnabled(true);
  }

  return (
    <section className="admin-panel friend-link-manager">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">结构化数据</p>
          <h2>友情链接</h2>
        </div>
        <span>{links.length}</span>
      </div>
      <div className="metadata-workspace">
        <div className="upload-fields friend-link-form">
          <label><span>显示名</span><input value={name} onChange={(event) => setName(event.target.value)} placeholder="站点或朋友名称" /></label>
          <label><span>头像图标 URL</span><input value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} placeholder="https://example.com/avatar.png" /></label>
          <label><span>链接 URL</span><input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com" /></label>
          <label className="check-field">
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
            <span>公开显示</span>
          </label>
          <button type="button" onClick={() => void addLink()}>新增友链</button>
        </div>
        <StructuredListPanel
          title="友链列表"
          eyebrow="友情链接"
          count={links.length}
          emptyText="暂无友情链接。"
        >
          {links.map((link) => (
            <MetadataRow
              imageUrl={link.avatarUrl}
              key={link.id}
              title={link.name}
              meta={link.url}
              detail={link.enabled ? '已启用' : '已隐藏'}
              onDelete={() => void save(links.filter((item) => item.id !== link.id), '友情链接已删除')}
            />
          ))}
        </StructuredListPanel>
      </div>
    </section>
  );
}

function StructuredListPanel({
  title,
  eyebrow,
  count,
  emptyText,
  children,
}: {
  title: string;
  eyebrow: string;
  count: number;
  emptyText: string;
  children: React.ReactNode;
}) {
  return (
    <div className="structured-list-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
        </div>
        <span>{count}</span>
      </div>
      <div className="metadata-list">
        {count > 0 ? children : <p className="muted">{emptyText}</p>}
      </div>
    </div>
  );
}

function MetadataRow({
  imageUrl,
  title,
  meta,
  detail,
  onEdit,
  onDelete,
}: {
  imageUrl: string;
  title: string;
  meta: string;
  detail: string;
  onEdit?: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="metadata-row">
      <img src={imageUrl} alt="" />
      <div>
        <strong>{title}</strong>
        <span>{meta}</span>
        <small>{detail}</small>
      </div>
      <div className="metadata-row-actions">
        {onEdit && <button type="button" onClick={onEdit}>编辑</button>}
        <button className="danger-action" type="button" onClick={onDelete}>删除</button>
      </div>
    </div>
  );
}

function JsonManager<T>({
  title,
  value,
  onSave,
  onSuccess,
  compact = false,
}: {
  title: string;
  value: T;
  onSave: (value: T) => Promise<unknown>;
  onSuccess?: () => void;
  compact?: boolean;
}) {
  const [text, setText] = useState(JSON.stringify(value, null, 2));
  const [error, setError] = useState('');

  useEffect(() => {
    setText(JSON.stringify(value, null, 2));
    setError('');
  }, [value]);

  function parseText(): T | undefined {
    try {
      setError('');
      return JSON.parse(text) as T;
    } catch (parseError) {
      setError(parseError instanceof Error ? `JSON 格式有误：${parseError.message}` : 'JSON 格式有误');
      return undefined;
    }
  }

  function formatJson() {
    const parsed = parseText();
    if (parsed === undefined) return;
    setText(JSON.stringify(parsed, null, 2));
  }

  async function saveJson() {
    const parsed = parseText();
    if (parsed === undefined) return;
    try {
      await onSave(parsed);
      onSuccess?.();
    } catch (saveError) {
      setError(saveError instanceof Error ? `保存失败：${saveError.message}` : '保存失败');
    }
  }

  const content = (
    <>
      <div className="panel-heading">
        <div>
          <p className="eyebrow">结构化数据</p>
          <h2>{title}</h2>
        </div>
      </div>
      <textarea className="json-input" value={text} onChange={(event) => {
        setText(event.target.value);
        if (error) setError('');
      }} aria-invalid={Boolean(error)} />
      {error && <p className="json-error" role="alert">{error}</p>}
      <div className="json-actions">
        <button type="button" onClick={formatJson}>格式化 JSON</button>
        <button type="button" onClick={() => void saveJson()}>保存</button>
      </div>
    </>
  );

  if (compact) {
    return <div className="json-compact">{content}</div>;
  }

  return <section className="admin-panel json-panel">{content}</section>;
}



function labToolAdminTarget(tool: LabTool): string {
  if (tool.kind === 'external') return tool.url;
  if (tool.kind === 'internal') return tool.route;
  return `/lab/${tool.id}`;
}

function labToolAdminKindLabel(tool: LabTool): string {
  if (tool.kind === 'external') return '外部链接';
  if (tool.kind === 'internal') return '内部应用';
  return 'Markdown 页面';
}

function formatDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(parsed);
}

function slugifyId(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function emptyPost(): BlogPost {
  return {
    path: '',
    frontmatter: {
      title: '',
      slug: '',
      date: new Date().toISOString().slice(0, 10),
      tags: [],
      summary: '',
      cover: '',
      published: false,
    },
    body: '',
  };
}

function withMeta(post: BlogPost, frontmatter: Partial<BlogPost['frontmatter']>): BlogPost {
  return { ...post, frontmatter: { ...post.frontmatter, ...frontmatter } };
}

export default Admin;
