import { useEffect, useState } from 'react';
import { api } from './api';
import type { BlogPost, PhotoEntry } from '../shared/types';
import type { CarriageMapDocument, CarriageTrip } from '../shared/carriageMap';
import type { CarriageTarget } from '../shared/carriage';
import { validateCarriageMap } from '../shared/carriageMap';
export function CarriageMapManager({ posts, photos }: { posts: BlogPost[]; photos: PhotoEntry[] }) {
  const [map, setMap] = useState<CarriageMapDocument>();
  const [selected, setSelected] = useState<{ kind: 'placements' | 'trips'; id: string }>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  async function load() {
    setBusy(true);
    setError('');
    try {
      setMap(await api.carriageMap());
      setSelected(undefined);
      setDirty(false);
      setMessage('');
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const point = map && selected ? map[selected.kind].find((p) => p.id === selected.id) : undefined;
  function change(patch: Partial<CarriageTrip>) {
    if (!map || !selected) return;
    setMap({
      ...map,
      [selected.kind]: map[selected.kind].map((p) =>
        p.id === selected.id ? { ...p, ...patch } : p,
      ),
    });
    setDirty(true);
    setMessage('');
  }
  function add(kind: 'placements' | 'trips') {
    if (!map) return;
    const id = `place-${crypto.randomUUID().slice(0, 8)}`;
    const point =
      kind === 'trips'
        ? { id, title: '新的出行', longitude: 0, latitude: 0, published: false, targets: [] }
        : { id, longitude: 0, latitude: 0, targets: [] };
    setMap({ ...map, [kind]: [...map[kind], point] });
    setSelected({ kind, id });
    setDirty(true);
    setMessage('');
  }
  function toggle(target: CarriageTarget, checked: boolean) {
    const key = (t: CarriageTarget) => (t.kind === 'post' ? `post:${t.slug}` : `photo:${t.id}`);
    const next = (point?.targets || []).filter((t) => key(t) !== key(target));
    change({ targets: checked ? [...next, target] : next });
  }
  async function save() {
    if (!map) return;
    setError('');
    setMessage('');
    try {
      validateCarriageMap(map);
      setBusy(true);
      setMap(await api.saveCarriageMap(map));
      setDirty(false);
      setMessage('地图已保存，发布站点后生效。');
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setBusy(false);
    }
  }
  const unavailable = (point?.targets || []).filter((t) =>
    t.kind === 'post'
      ? !posts.some((p) => p.frontmatter.slug === t.slug)
      : !photos.some((p) => p.id === t.id),
  );
  return (
    <section className="admin-panel carriage-map-manager">
      <header>
        <p className="eyebrow">沿途的记忆</p>
        <h2>旅行地图</h2>
        <p>
          管理墙上地图与展开地图的红点。选择已有文章或摄影；没有作品的旅行也可以单独记录。保存后请到“发布”更新公开站点。
        </p>
      </header>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <div className="admin-map-actions">
        <button onClick={() => void load()} disabled={busy}>
          {' '}
          {dirty ? '放弃修改并重新加载' : '重新加载'}
        </button>
        <button className="primary-action" onClick={() => void save()} disabled={busy || !map}>
          保存地图
        </button>
        {dirty && <span>有未保存的修改</span>}
      </div>
      {!map && !busy && <button onClick={() => void load()}>重试加载地图</button>}
      {map && (
        <fieldset disabled={busy} className="admin-map-fields">
          <div className="admin-map-layout">
            <aside>
              <h3>内容地点</h3>
              <p>没有可用关联内容时，公开地图会隐藏此点。</p>
              {map.placements.map((p) => (
                <button
                  key={p.id}
                  className={
                    selected?.kind === 'placements' && selected.id === p.id ? 'active' : ''
                  }
                  onClick={() => setSelected({ kind: 'placements', id: p.id })}
                >
                  {p.id}
                </button>
              ))}
              <button onClick={() => add('placements')}>新增内容地点</button>
              <h3>独立出行</h3>
              {map.trips.map((p) => (
                <button
                  key={p.id}
                  className={selected?.kind === 'trips' && selected.id === p.id ? 'active' : ''}
                  onClick={() => setSelected({ kind: 'trips', id: p.id })}
                >
                  {p.title}
                </button>
              ))}
              <button onClick={() => add('trips')}>新增出行记录</button>
            </aside>
            <div className="admin-map-editor">
              {point && selected ? (
                <>
                  <p>地点 ID：{point.id}</p>
                  <label>
                    地理位置标签
                    <input
                      value={point.label || ''}
                      maxLength={160}
                      placeholder="如：云南·德钦·雨崩村"
                      onChange={(e) => change({ label: e.target.value || undefined })}
                    />
                  </label>
                  {selected.kind === 'trips' && (
                    <>
                      <label>
                        名称
                        <input
                          value={(point as CarriageTrip).title}
                          onChange={(e) => change({ title: e.target.value })}
                        />
                      </label>
                      <label>
                        日期
                        <input
                          type="date"
                          value={(point as CarriageTrip).date || ''}
                          onChange={(e) => change({ date: e.target.value || undefined })}
                        />
                      </label>
                      <label className="admin-map-check">
                        <input
                          type="checkbox"
                          checked={(point as CarriageTrip).published}
                          onChange={(e) => change({ published: e.target.checked })}
                        />
                        公开此出行记录
                      </label>
                    </>
                  )}
                  <div className="admin-map-coordinates">
                    <label>
                      经度
                      <input
                        type="number"
                        step="any"
                        min="-180"
                        max="180"
                        value={Number.isNaN(point.longitude) ? '' : point.longitude}
                        onChange={(e) => change({ longitude: e.target.valueAsNumber })}
                      />
                    </label>
                    <label>
                      纬度
                      <input
                        type="number"
                        step="any"
                        min="-90"
                        max="90"
                        value={Number.isNaN(point.latitude) ? '' : point.latitude}
                        onChange={(e) => change({ latitude: e.target.valueAsNumber })}
                      />
                    </label>
                  </div>
                  <p>
                    东经为正，西经为负；北纬为正，南纬为负。可为同一地点关联多篇文章和多张照片。
                  </p>
                  <fieldset>
                    <legend>关联文章</legend>
                    {posts.map((p) => (
                      <label className="admin-map-check" key={p.frontmatter.slug}>
                        <input
                          type="checkbox"
                          checked={
                            point.targets?.some(
                              (t) => t.kind === 'post' && t.slug === p.frontmatter.slug,
                            ) || false
                          }
                          onChange={(e) =>
                            toggle({ kind: 'post', slug: p.frontmatter.slug }, e.target.checked)
                          }
                        />
                        {`文章：${p.frontmatter.title}${p.frontmatter.published ? '' : '（草稿，不公开）'}`}
                      </label>
                    ))}
                  </fieldset>
                  <fieldset>
                    <legend>关联摄影</legend>
                    {photos.map((p) => (
                      <label className="admin-map-check" key={p.id}>
                        <input
                          type="checkbox"
                          checked={
                            point.targets?.some((t) => t.kind === 'photo' && t.id === p.id) || false
                          }
                          onChange={(e) => toggle({ kind: 'photo', id: p.id }, e.target.checked)}
                        />
                        {`摄影：${p.title}${p.published ? '' : '（未公开）'}`}
                      </label>
                    ))}
                  </fieldset>
                  {unavailable.length > 0 && (
                    <fieldset>
                      <legend>已不可用的关联（公开时自动隐藏）</legend>
                      {unavailable.map((t, i) => (
                        <label className="admin-map-check" key={i}>
                          <input type="checkbox" checked onChange={() => toggle(t, false)} />
                          {t.kind === 'post' ? t.slug : t.id}
                        </label>
                      ))}
                    </fieldset>
                  )}
                  <button
                    className="danger-action"
                    onClick={() => {
                      setMap({
                        ...map,
                        [selected.kind]: map[selected.kind].filter((p) => p.id !== selected.id),
                      });
                      setSelected(undefined);
                      setDirty(true);
                      setMessage('');
                    }}
                  >
                    删除此地点
                  </button>
                </>
              ) : (
                <p>选择左侧地点进行编辑，或添加新的记录。</p>
              )}
            </div>
          </div>
        </fieldset>
      )}
    </section>
  );
}
