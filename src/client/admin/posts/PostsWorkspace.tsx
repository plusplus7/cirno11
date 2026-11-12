import { TextField } from '../components/TextField';
import type { BlogPost } from '../../../shared/types';
import type { PostEditor } from './types';

export function PostsWorkspace({ editor, posts }: { editor: PostEditor; posts: BlogPost[] }) {
  const {
    postLibraryVisible,
    toggleLibrary,
    draft,
    editMeta,
    editBody,
    loadDraft,
    deletePost,
    previewState,
    preview,
    saveDraft,
  } = editor;
  return (
    <div
      className={`admin-tab-panel post-workspace ${postLibraryVisible ? '' : 'library-hidden'}`}
      role="tabpanel"
    >
      <section className="admin-panel post-editor">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Markdown 编辑</p>
            <h2>文章编辑</h2>
          </div>
          <div className="panel-actions">
            <span>{draft.frontmatter.published ? '已发布' : '草稿'}</span>
            <button type="button" onClick={toggleLibrary}>
              {postLibraryVisible ? '隐藏文章库' : `显示文章库 (${posts.length})`}
            </button>
          </div>
        </div>
        <div className="field-grid">
          <TextField
            label="标题"
            value={draft.frontmatter.title}
            placeholder="文章标题"
            onValueChange={(value) => editMeta({ title: value })}
          />
          <TextField
            label="标识"
            value={draft.frontmatter.slug}
            placeholder="url-slug"
            onValueChange={(value) => editMeta({ slug: value })}
          />
          <TextField
            label="日期"
            value={draft.frontmatter.date}
            placeholder="YYYY-MM-DD"
            onValueChange={(value) => editMeta({ date: value })}
          />
          <TextField
            label="标签"
            value={draft.frontmatter.tags.join(', ')}
            placeholder="安全, 生活"
            onValueChange={(value) =>
              editMeta({
                tags: value
                  .split(',')
                  .map((item) => item.trim())
                  .filter(Boolean),
              })
            }
          />
          <TextField
            label="摘要"
            value={draft.frontmatter.summary ?? ''}
            placeholder="用于列表、搜索和 SEO 的文章摘要"
            onValueChange={(value) => editMeta({ summary: value })}
            multiline
          />
          <TextField
            label="封面 URL"
            value={draft.frontmatter.cover ?? ''}
            placeholder="/media/covers/example.jpg"
            onValueChange={(value) => editMeta({ cover: value })}
          />
        </div>
        <TextField
          label="正文 Markdown"
          className="markdown-input"
          value={draft.body}
          onValueChange={(value) => editBody(value)}
          multiline
        />
        <div className="action-bar">
          <button type="button" onClick={() => void saveDraft(false)}>
            保存草稿
          </button>
          <button className="primary-action" type="button" onClick={() => void saveDraft(true)}>
            发布文章
          </button>
        </div>
      </section>

      <section className="admin-panel preview-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">渲染预览</p>
            <h2>预览</h2>
          </div>
          <span>
            {previewState === 'loading'
              ? '更新中'
              : previewState === 'error'
                ? '预览失败'
                : '实时预览'}
          </span>
        </div>
        {previewState === 'error' && (
          <p className="preview-error">预览生成失败，正文仍可继续编辑。</p>
        )}
        <div
          className="preview article-body"
          dangerouslySetInnerHTML={{
            __html: preview || '<p>输入 Markdown 后，这里会自动显示当前草稿的渲染效果。</p>',
          }}
        />
      </section>

      {postLibraryVisible && (
        <aside className="admin-panel post-list-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">文章库</p>
              <h2>文章库</h2>
            </div>
            <div className="panel-actions">
              <span>{posts.length}</span>
              <button type="button" onClick={toggleLibrary}>
                隐藏
              </button>
            </div>
          </div>
          <div className="admin-list">
            {posts.length > 0 ? (
              posts.map((post) => (
                <div className="admin-list-item" key={post.frontmatter.slug}>
                  <button className="load-post" type="button" onClick={() => loadDraft(post)}>
                    <strong>{post.frontmatter.title || post.frontmatter.slug}</strong>
                  </button>
                  <button
                    className="danger-action"
                    type="button"
                    onClick={() => void deletePost(post.frontmatter.slug)}
                  >
                    删除
                  </button>
                </div>
              ))
            ) : (
              <p className="muted">暂无文章。</p>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
