import { TextField } from '../components/TextField';
import type { PhotoEntry } from '../../../shared/types';

import { useState } from 'react';

import type { AzureBlobSasInfo } from '../../../shared/azurePhoto';

import {
  inspectAzureBlobSas,
  isAzureBlobUrl,
  azureSasDaysRemaining,
} from '../../../shared/azurePhoto';

import { api } from '../../api';

import { StructuredListPanel, MetadataRow } from '../components/StructuredList';

import { formatDate } from '../formatDate';

type PhotoSourceMode = 'upload' | 'azure';

export function PhotoManager({
  photos,
  setPhotos,
  onSuccess,
}: {
  photos: PhotoEntry[];
  setPhotos: (photos: PhotoEntry[]) => void;
  onSuccess: (message: string) => void;
}) {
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
      const tags = tagsText
        .split(/[,，]/)
        .map((tag) => tag.trim())
        .filter(Boolean);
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
        ? photos.map((photo) => (photo.id === editingId ? candidate : photo))
        : [candidate, ...photos];
      setPhotos(await api.savePhotos(next));
      onSuccess(
        editingId
          ? 'Azure 照片链接已更新'
          : sourceMode === 'azure'
            ? 'Azure 照片已添加'
            : '照片已上传并保存',
      );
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
            <button
              aria-pressed={sourceMode === 'upload'}
              disabled={Boolean(editingId)}
              type="button"
              onClick={() => {
                setSourceMode('upload');
                setFormError('');
              }}
            >
              本地上传
            </button>
            <button
              aria-pressed={sourceMode === 'azure'}
              type="button"
              onClick={() => {
                setSourceMode('azure');
                setFormError('');
              }}
            >
              Azure SAS
            </button>
          </div>
          {editingId && (
            <p className="photo-source-summary">
              正在更新 Azure 照片 <code>{editingId}</code>。照片 ID 和其他元数据会保留。
            </p>
          )}
          <TextField
            label="照片标题"
            value={title}
            placeholder="照片标题"
            onValueChange={setTitle}
          />
          <TextField
            label="拍摄日期"
            value={date}
            placeholder="YYYY-MM-DD"
            onValueChange={setDate}
          />
          <TextField
            label="地点"
            value={location}
            placeholder="拍摄地点"
            onValueChange={setLocation}
          />
          <TextField
            label="标签"
            value={tagsText}
            placeholder="旅行, 城市（逗号分隔）"
            onValueChange={setTagsText}
          />
          <label className="check-field">
            <input
              type="checkbox"
              checked={published}
              onChange={(event) => setPublished(event.target.checked)}
            />
            <span>公开发布</span>
          </label>
          {sourceMode === 'upload' ? (
            <label>
              <span>图片文件</span>
              <input
                key={fileInputKey}
                type="file"
                accept="image/*"
                onChange={(event) => setFile(event.target.files?.[0])}
              />
            </label>
          ) : (
            <>
              <label>
                <span>Azure Blob SAS URL</span>
                <textarea
                  aria-describedby="azure-photo-help"
                  aria-invalid={formError ? 'true' : undefined}
                  value={azureUrl}
                  onChange={(event) => {
                    setAzureUrl(event.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="https://account.blob.core.windows.net/container/photo.jpg?sr=b&sp=r&spr=https&..."
                />
              </label>
              <p className="photo-source-summary" id="azure-photo-help">
                链接会公开给访客；仅接受 Blob 级、只读、HTTPS 且未过期的 SAS。服务器只保存 WebP
                缩略图。
              </p>
              {azurePreview && (
                <div className="azure-photo-preview">
                  <img src={azureUrl} alt="" referrerPolicy="no-referrer" />
                  <span>
                    <strong>{azurePreview.sourceLabel}</strong>
                    <small>{azureStatus(azurePreview)}</small>
                  </span>
                </div>
              )}
            </>
          )}
          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}
          <div className="action-bar">
            {editingId && (
              <button type="button" onClick={resetForm} disabled={submitting}>
                取消编辑
              </button>
            )}
            <button type="button" onClick={() => void addPhoto()} disabled={submitting}>
              {submitting
                ? '处理中…'
                : editingId
                  ? '保存 Azure 链接'
                  : sourceMode === 'azure'
                    ? '添加 Azure 照片'
                    : '上传照片'}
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

export function azurePhotoInfo(photo: PhotoEntry): AzureBlobSasInfo | undefined {
  if (!isAzureBlobUrl(photo.imageUrl)) return undefined;
  try {
    return inspectAzureBlobSas(photo.imageUrl);
  } catch {
    return undefined;
  }
}

export function azureStatus(info: AzureBlobSasInfo): string {
  const remaining = azureSasDaysRemaining(info.expiresAt);
  if (remaining < 0) return `Azure · SAS 已过期 ${formatDate(info.expiresAt)}`;
  if (remaining <= 30)
    return `Azure · SAS 将于 ${formatDate(info.expiresAt)} 到期（剩余 ${remaining} 天）`;
  return `Azure · SAS 到期 ${formatDate(info.expiresAt)}`;
}
