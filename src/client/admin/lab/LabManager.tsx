import { useMarkdownPreview } from '../posts/useMarkdownPreview';
import { TextField } from '../components/TextField';
import type { LabTool } from '../../../shared/types';

import { useState, useEffect } from 'react';

import { api, ApiError, type LabCatalog } from '../../api';

import { slugifyId } from '../slugifyId';

import { StructuredListPanel, MetadataRow } from '../components/StructuredList';

export function LabManager({
  catalog,
  setCatalog,
  onSuccess,
}: {
  catalog: LabCatalog;
  setCatalog: (catalog: LabCatalog) => void;
  onSuccess: (message: string) => void;
}) {
  const { tools, revision } = catalog;
  const [editingId, setEditingId] = useState<string | undefined>();
  const [name, setName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<LabTool['kind']>('external');
  const [target, setTarget] = useState('');
  const [body, setBody] = useState('');
  const { preview: labPreview, previewState: labPreviewState } = useMarkdownPreview(
    body,
    kind === 'page',
    false,
    kind,
  );
  const [enabled, setEnabled] = useState(true);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);

  async function save(nextTools: LabTool[], message: string) {
    setFormError('');
    setSaving(true);
    try {
      setCatalog(await api.saveLab(nextTools, revision));
      onSuccess(message);
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.code === 'LAB_REVISION_CONFLICT') {
        setNeedsReload(true);
      }
      const detail = error instanceof Error ? error.message : String(error);
      setFormError('未能保存杂物间改动。' + detail);
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function reloadCatalog() {
    setSaving(true);
    try {
      setCatalog(await api.lab());
      setNeedsReload(false);
      if (editingId) resetForm();
      else setFormError('');
    } catch (error) {
      setFormError(
        '未能重新读取杂物间入口。' + (error instanceof Error ? error.message : String(error)),
      );
    } finally {
      setSaving(false);
    }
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
    if (!editingId && tools.some((item) => item.id === id)) {
      setFormError('已有入口使用相同的标识。请换个名称，或编辑已存在的入口。');
      return;
    }
    const tool: LabTool =
      kind === 'external'
        ? {
            id,
            name: cleanName,
            description: cleanDescription,
            imageUrl: cleanImageUrl,
            kind: 'external',
            url: cleanTarget,
            enabled,
          }
        : kind === 'internal'
          ? {
              id,
              name: cleanName,
              description: cleanDescription,
              imageUrl: cleanImageUrl,
              kind: 'internal',
              route: cleanTarget,
              enabled,
            }
          : {
              id,
              name: cleanName,
              description: cleanDescription,
              imageUrl: cleanImageUrl,
              kind: 'page',
              body: cleanBody,
              enabled,
            };

    const nextTools = editingId
      ? tools.map((item) => (item.id === editingId ? tool : item))
      : [tool, ...tools];
    if (await save(nextTools, editingId ? '杂物间入口已更新' : '杂物间入口已新增')) {
      resetForm();
    }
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
      {formError && (
        <p className="form-error" role="alert">
          {formError}
        </p>
      )}
      {needsReload && (
        <button type="button" disabled={saving} onClick={() => void reloadCatalog()}>
          {editingId ? '重新读取目录并退出编辑' : '重新读取目录'}
        </button>
      )}
      <fieldset
        className="metadata-workspace lab-edit-workspace"
        disabled={saving || needsReload}
        aria-label="管理杂物间入口"
      >
        <div className="upload-fields lab-form">
          <TextField label="名称" value={name} placeholder="工具名称" onValueChange={setName} />
          <TextField
            label="图片 URL"
            value={imageUrl}
            placeholder="/images/tool.jpg"
            onValueChange={setImageUrl}
          />
          <TextField
            label="简介"
            value={description}
            placeholder="显示在标题下方的简短说明"
            onValueChange={setDescription}
            multiline
          />
          <label>
            <span>类型</span>
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value as LabTool['kind'])}
            >
              <option value="external">外部链接</option>
              <option value="internal">内部路由</option>
              <option value="page">Markdown 页面</option>
            </select>
          </label>
          {kind !== 'page' && (
            <TextField
              label={kind === 'external' ? '外部 URL' : '内部路由'}
              value={target}
              placeholder={kind === 'external' ? 'https://example.com' : '/tools/demo'}
              onValueChange={setTarget}
            />
          )}
          {kind === 'page' && (
            <TextField
              label="正文 Markdown"
              className="markdown-input"
              value={body}
              placeholder="写下这个页面的内容"
              onValueChange={setBody}
              multiline
            />
          )}
          <label className="check-field">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
            />
            <span>公开显示</span>
          </label>
          <div className="action-bar">
            <button type="button" onClick={() => void saveTool()}>
              {saving ? '正在保存…' : editingId ? '保存修改' : '新增入口'}
            </button>
            {editingId && (
              <button type="button" onClick={resetForm}>
                取消编辑
              </button>
            )}
          </div>
          {kind === 'page' && (
            <div className="lab-preview-block">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">渲染预览</p>
                  <h2>页面预览</h2>
                </div>
                <span>
                  {labPreviewState === 'loading'
                    ? '更新中'
                    : labPreviewState === 'error'
                      ? '预览失败'
                      : '实时预览'}
                </span>
              </div>
              {labPreviewState === 'error' && (
                <p className="preview-error">预览生成失败，正文仍可继续编辑。</p>
              )}
              <div
                className="preview article-body"
                dangerouslySetInnerHTML={{
                  __html:
                    labPreview || '<p>输入 Markdown 后，这里会自动显示当前页面的渲染效果。</p>',
                }}
              />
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
              onDelete={() =>
                void save(
                  tools.filter((item) => item.id !== tool.id),
                  '杂物间入口已删除',
                )
              }
            />
          ))}
        </StructuredListPanel>
      </fieldset>
    </section>
  );
}

export function labToolAdminTarget(tool: LabTool): string {
  if (tool.kind === 'external') return tool.url;
  if (tool.kind === 'internal') return tool.route;
  return `/lab/${tool.id}`;
}

export function labToolAdminKindLabel(tool: LabTool): string {
  if (tool.kind === 'external') return '外部链接';
  if (tool.kind === 'internal') return '内部应用';
  return 'Markdown 页面';
}
