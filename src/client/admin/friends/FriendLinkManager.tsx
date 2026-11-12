import { TextField } from '../components/TextField';
import type { FriendLink } from '../../../shared/types';

import { useState } from 'react';

import { api } from '../../api';

import { slugifyId } from '../slugifyId';

import { StructuredListPanel, MetadataRow } from '../components/StructuredList';

export function FriendLinkManager({
  links,
  setLinks,
  onSuccess,
}: {
  links: FriendLink[];
  setLinks: (links: FriendLink[]) => void;
  onSuccess: (message: string) => void;
}) {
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
    const link: FriendLink = {
      id,
      name: cleanName,
      avatarUrl: cleanAvatarUrl,
      url: cleanUrl,
      enabled,
    };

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
          <TextField
            label="显示名"
            value={name}
            placeholder="站点或朋友名称"
            onValueChange={setName}
          />
          <TextField
            label="头像图标 URL"
            value={avatarUrl}
            placeholder="https://example.com/avatar.png"
            onValueChange={setAvatarUrl}
          />
          <TextField
            label="链接 URL"
            value={url}
            placeholder="https://example.com"
            onValueChange={setUrl}
          />
          <label className="check-field">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
            />
            <span>公开显示</span>
          </label>
          <button type="button" onClick={() => void addLink()}>
            新增友链
          </button>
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
              onDelete={() =>
                void save(
                  links.filter((item) => item.id !== link.id),
                  '友情链接已删除',
                )
              }
            />
          ))}
        </StructuredListPanel>
      </div>
    </section>
  );
}
