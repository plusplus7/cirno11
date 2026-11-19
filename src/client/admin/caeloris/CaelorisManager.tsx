import { useState, useEffect } from 'react';
import { api } from '../../api';

export default function CaelorisManager() {
  const [files, setFiles] = useState<File[]>([]);
  const [crs, setCrs] = useState('WGS84');
  const [tags, setTags] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [uploads, setUploads] = useState<Awaited<ReturnType<typeof api.caelorisUploads>>>([]);
  async function refresh() {
    setUploads(await api.caelorisUploads());
  }
  useEffect(() => {
    void refresh().catch((e) => setStatus(String(e)));
  }, []);
  async function publish() {
    setBusy(true);
    const messages: string[] = [];
    try {
      const { prepare } = await import('./prepare.mjs');
      for (const file of files) {
        try {
          const routes = await prepare(
            file,
            crs,
            tags
              .split(/[,，、]/)
              .map((t) => t.trim())
              .filter(Boolean),
          );
          const { added } = await api.uploadCaeloris(file, routes);
          messages.push(file.name + (added ? '：已公开 ' + added + ' 条轨迹' : '：已上传过'));
        } catch (error) {
          messages.push(file.name + '：' + String(error));
        }
      }
      await refresh();
    } catch (error) {
      messages.push(String(error));
    } finally {
      setBusy(false);
      setStatus(messages.join('\n'));
    }
  }
  async function rename() {
    if (!editing || !editing.name.trim()) return;
    setBusy(true);
    try {
      const { name } = await api.renameCaeloris(editing.id, editing.name.trim());
      setUploads((rows) =>
        rows.map((row) => ({
          ...row,
          routes: row.routes.map((route) => (route.id === editing.id ? { ...route, name } : route)),
        })),
      );
      setEditing(null);
      setStatus('路线已更名为「' + name + '」');
    } catch (error) {
      setStatus(String(error));
    } finally {
      setBusy(false);
    }
  }
  async function remove(hash: string, filename: string) {
    if (!window.confirm('撤下「' + filename + '」的全部轨迹并移除原件？')) return;
    setBusy(true);
    try {
      await api.removeCaeloris(hash);
      await refresh();
      setStatus('已撤下');
    } catch (error) {
      setStatus(String(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="admin-tab-panel caeloris-manager" role="tabpanel" aria-label="Caeloris">
      <header className="caeloris-heading">
        <h2>Caeloris 轨迹管理</h2>
        <a href="/lab/caeloris/">查看公开地图 ↗</a>
      </header>
      <div className="caeloris-columns">
        <form
          className="admin-panel caeloris-upload"
          onSubmit={(e) => {
            e.preventDefault();
            void publish();
          }}
        >
          <div className="panel-heading">
            <h3>上传轨迹</h3>
          </div>
          <fieldset disabled={busy}>
            <label>
              轨迹文件
              <input
                type="file"
                multiple
                required
                accept=".gpx,.kml,.kmz,.fit,.tcx,.geojson,.json"
                aria-describedby="caeloris-file-hint"
                onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
              />
            </label>
            <small id="caeloris-file-hint">可多选，每个文件最多 16 MiB。</small>
            <label>
              源坐标系
              <select value={crs} onChange={(e) => setCrs(e.target.value)}>
                <option>WGS84</option>
                <option>GCJ-02</option>
              </select>
            </label>
            <label>
              标签
              <input
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="多个标签用逗号分隔"
              />
            </label>
            <div className="action-bar">
              <button disabled={!files.length}>上传并公开</button>
            </div>
          </fieldset>
        </form>
        <section className="admin-panel caeloris-library">
          <div className="panel-heading">
            <h3>已上传文件</h3>
            <span>{uploads.length} 个文件</span>
          </div>
          {!uploads.length && <p>上传后，可在这里为路线改名或撤下整个文件。</p>}
          {uploads.map((row) => (
            <section key={row.hash} className="caeloris-file">
              <header>
                <div>
                  <h4>{row.filename}</h4>
                  <small>{row.count} 条路线</small>
                </div>
                <button
                  type="button"
                  className="caeloris-withdraw"
                  disabled={busy}
                  onClick={() => void remove(row.hash, row.filename)}
                >
                  撤下文件
                </button>
              </header>
              <ul>
                {row.routes.map((route) => (
                  <li key={route.id}>
                    {editing?.id === route.id ? (
                      <form
                        className="caeloris-edit"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void rename();
                        }}
                      >
                        <label>
                          路线名称
                          <input
                            autoFocus
                            required
                            maxLength={512}
                            disabled={busy}
                            value={editing.name}
                            onChange={(e) => setEditing({ id: route.id, name: e.target.value })}
                          />
                        </label>
                        <div className="panel-actions">
                          <button disabled={busy || !editing.name.trim()}>保存</button>
                          <button type="button" disabled={busy} onClick={() => setEditing(null)}>
                            取消
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="caeloris-route">
                        <div>
                          {route.name}
                          {route.tags.length > 0 && <small>{route.tags.join(' · ')}</small>}
                        </div>
                        <div className="panel-actions">
                          <button
                            disabled={busy}
                            onClick={() => {
                              setStatus('');
                              setEditing(route);
                            }}
                          >
                            修改名称
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </section>
      </div>
      <p className="caeloris-status" role="status">
        {status}
      </p>
    </section>
  );
}
