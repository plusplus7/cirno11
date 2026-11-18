import { useState, useEffect } from 'react';
import { api } from '../../api';

export default function CaelorisManager() {
  const [files, setFiles] = useState<File[]>([]);
  const [crs, setCrs] = useState('');
  const [category, setCategory] = useState('');
  const [tags, setTags] = useState('');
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
            category.trim(),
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
    <section className="admin-panel">
      <h2>Caeloris · 轨迹管理</h2>
      <p>
        上传后，访客可浏览轨迹的地点、采样时间和海拔。<a href="/lab/caeloris/">打开 Caeloris ↗</a>
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void publish();
        }}
      >
        <fieldset disabled={busy}>
          <label>
            轨迹文件（每个最多 16 MiB）
            <input
              type="file"
              required
              multiple
              accept=".gpx,.kml,.kmz,.fit,.tcx,.geojson,.json"
              onChange={(e) => {
                setFiles(Array.from(e.target.files ?? []));
                setCrs('');
              }}
            />
          </label>
          <label>
            本批文件的源坐标系
            <select required value={crs} onChange={(e) => setCrs(e.target.value)}>
              <option value="">请选择</option>
              <option>WGS84</option>
              <option>GCJ-02</option>
            </select>
          </label>
          <label>
            分类
            <input maxLength={128} value={category} onChange={(e) => setCategory(e.target.value)} />
          </label>
          <label>
            标签（以逗号分隔）
            <input value={tags} onChange={(e) => setTags(e.target.value)} />
          </label>
          <button disabled={!files.length || !crs}>{busy ? '处理中…' : '上传并公开'}</button>
        </fieldset>
      </form>
      <p role="status" style={{ whiteSpace: 'pre-line' }}>
        {status}
      </p>
      <h3>已上传文件</h3>
      <ul>
        {uploads.map((row) => (
          <li key={row.hash}>
            {row.filename} · {row.count} 条{' '}
            <button disabled={busy} onClick={() => void remove(row.hash, row.filename)}>
              撤下
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
