import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildRadioCatalog,
  composeJourney,
  parsePocket,
  parseRadioState,
  radioChannels,
  radioSearch,
} from '../../shared/readingRadio';
import type { RadioItem, RadioState } from '../../shared/readingRadio';
import type { SiteData } from '../../shared/types';
import { validateSiteData } from '../../shared/validation';
import './radio.css';
import { ContentReader } from './ContentReader';

const pocketKey = 'plusplus7.reading-radio.pocket.v1';
const avatar = new URL('../assets/fox-header-avatar.webp', import.meta.url).href;

function RadioPhoto({
  item,
  source,
}: {
  item: Extract<RadioItem, { kind: 'photo' }>;
  source?: string;
}) {
  const [failed, setFailed] = useState(false);
  const preview = source || item.photo.thumbnailUrl;
  return (
    <div className="radio-photo-window">
      {failed || !preview ? (
        <p className="radio-photo-error">
          这张照片暂未显影。
          <br />
          仍可查看原片，或翻到下一段。
        </p>
      ) : (
        <img src={preview} alt={item.title} onError={() => setFailed(true)} />
      )}
      <span className="radio-photo-corner" aria-hidden="true" />
    </div>
  );
}

export default function ReadingRadio() {
  const [data, setData] = useState<SiteData>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sources, setSources] = useState<Record<string, string>>({});
  const [state, setState] = useState(() => parseRadioState(location.search));
  const [query, setQuery] = useState('');
  const [pocket, setPocket] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [share, setShare] = useState('');
  const [reader, setReader] = useState<RadioItem>();
  const bootedPocket = useRef(false);
  useEffect(() => {
    document.documentElement.classList.add('reading-radio-mode');
    return () => document.documentElement.classList.remove('reading-radio-mode');
  }, []);
  useEffect(() => {
    const pop = () => {
      setReader(undefined);
      setState(parseRadioState(location.search));
    };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    fetch('/data/manifest.json', { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((value) => {
        if (!controller.signal.aborted) setData(validateSiteData(value));
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    // Optional prepared photographs never gate the manifest or text controls.
    fetch('/data/carriage-scene.json', { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((value) => {
        if (controller.signal.aborted || !Array.isArray(value?.objects)) return;
        const next: Record<string, string> = {};
        for (const o of value.objects)
          if (
            o?.asset === 'photo' &&
            o?.action?.kind === 'photo' &&
            typeof o.action.id === 'string' &&
            typeof o.photoSource === 'string' &&
            /^\/generated\/carriage\/photos\/[a-f0-9]+\.webp$/.test(o.photoSource)
          )
            next[o.action.id] = o.photoSource;
        setSources(next);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [attempt]);
  const catalog = useMemo(() => (data ? buildRadioCatalog(data) : []), [data]);
  const journey = useMemo(
    () => composeJourney(catalog, state),
    [catalog, state.channel, state.minutes, state.edition],
  );
  const current = journey.items.find((i) => i.id === state.item) || journey.items[0];
  const position = current ? journey.items.indexOf(current) : 0;
  useEffect(() => {
    if (!data || bootedPocket.current) return;
    bootedPocket.current = true;
    try {
      const raw = localStorage.getItem(pocketKey);
      const ids = parsePocket(raw, catalog);
      setPocket(ids);
      if (raw) {
        let stored: unknown;
        try {
          stored = raw.length <= 20000 ? JSON.parse(raw) : null;
        } catch {
          stored = null;
        }
        if (!Array.isArray(stored) || stored.length !== ids.length)
          setNotice('已忽略口袋中过期或无效的记录。');
      }
    } catch {
      setNotice('口袋暂存在本次浏览中。');
    }
  }, [data, catalog]);
  function tune(changes: Partial<RadioState>) {
    const next = { ...state, ...changes };
    history.pushState({}, '', '/lab/reading-radio' + radioSearch(next));
    setState(next);
    setShare('');
    setReader(undefined);
  }
  function choose(item: RadioItem) {
    tune({ channel: item.channel, minutes: 'all', edition: 0, item: item.id });
  }
  function togglePocket() {
    if (!current) return;
    const next = pocket.includes(current.id)
      ? pocket.filter((id) => id !== current.id)
      : [...pocket, current.id].slice(-200);
    setPocket(next);
    try {
      localStorage.setItem(pocketKey, JSON.stringify(next));
      setNotice(next.includes(current.id) ? '已放进口袋，下次还在。' : '已从口袋移出。');
    } catch {
      setNotice('口袋暂存在本次浏览中，浏览器未允许保存。');
    }
  }
  async function shareJourney() {
    const url = new URL(
      '/lab/reading-radio' + radioSearch({ ...state, item: current?.id || '' }),
      location.origin,
    ).href;
    setShare(url);
    try {
      await navigator.clipboard.writeText(url);
      setNotice('旅程链接已复制。');
    } catch {
      setNotice('可选择下方链接，手动复制。');
    }
  }
  const filtered = catalog.filter((i) =>
    `${i.title} ${i.kind === 'post' ? i.post.tags.join(' ') : i.photo.location}`
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase()),
  );
  const channel = radioChannels.find((c) => c.id === state.channel)!;
  return (
    <main className="reading-radio">
      <header className="radio-masthead">
        <a className="radio-brand" href="/">
          <img src={avatar} alt="加七的红狼头像" />
          <span>
            加七的沿途收藏<small>私人阅读实验 · 随车开放</small>
          </span>
        </a>
        <h1>沿途阅读电台</h1>
        <nav aria-label="离开电台">
          <a href="/lab/carriage">去车厢坐坐</a>
          <a href="/">
            返回博客 <span aria-hidden="true">↗</span>
          </a>
        </nav>
      </header>
      <div className="radio-cabin">
        <aside className="radio-console" aria-label="电台控制台">
          <div className="radio-machine">
            <div className="radio-machine-label">
              <span>沿途</span>
              <span aria-hidden="true">拾光调谐器</span>
            </div>
            <div className="radio-tuning-glass" aria-hidden="true">
              <div className="radio-dial-ticks">
                {Array.from({ length: 25 }, (_, i) => (
                  <i key={i} style={{ height: i % 4 === 0 ? 24 : 12 }} />
                ))}
              </div>
              <div
                className="radio-needle"
                style={{
                  left: `${8 + radioChannels.findIndex((c) => c.id === state.channel) * 28}%`,
                }}
              />
              <div className="radio-scale-names">
                <span>全部</span>
                <span>远方</span>
                <span>手艺</span>
                <span>日常</span>
              </div>
            </div>
            <div className="radio-knob-row">
              <span className="radio-speaker" aria-hidden="true" />
              <div
                className="radio-knob"
                aria-hidden="true"
                style={{
                  transform: `rotate(${-135 + radioChannels.findIndex((c) => c.id === state.channel) * 90}deg)`,
                }}
              >
                <i />
              </div>
              <span className="radio-speaker" aria-hidden="true" />
            </div>
            <label className="radio-range-label">
              调到感兴趣的频段
              <input
                type="range"
                min="0"
                max="3"
                step="1"
                aria-label="调谐频道"
                aria-valuetext={channel.name}
                value={radioChannels.findIndex((c) => c.id === state.channel)}
                onChange={(e) =>
                  tune({ channel: radioChannels[Number(e.target.value)].id, item: '', edition: 0 })
                }
              />
            </label>
            <div className="radio-channel-keys">
              {radioChannels.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={state.channel === c.id}
                  onClick={() => tune({ channel: c.id, item: '', edition: 0 })}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>
          <fieldset className="radio-time">
            <legend>这一段，留多久？</legend>
            {([5, 15, 'all'] as const).map((time) => (
              <button
                type="button"
                key={time}
                aria-pressed={state.minutes === time}
                onClick={() => tune({ minutes: time, item: '', edition: 0 })}
              >
                {time === 'all' ? '慢慢逛' : `${time}分钟`}
              </button>
            ))}
          </fieldset>
          <button
            className="radio-retune"
            type="button"
            onClick={() => tune({ edition: (state.edition + 1) % 10000, item: '' })}
          >
            <span aria-hidden="true">⤨</span> 换一段旅程
          </button>
          <div className="radio-console-note">
            <span className="radio-on-light" aria-hidden="true" /> {channel.description}
          </div>
          <details className="radio-pocket">
            <summary>
              旅途口袋 <span>{pocket.length}</span>
            </summary>
            {pocket.length ? (
              pocket.map((id) => {
                const item = catalog.find((i) => i.id === id);
                return item ? (
                  <button type="button" key={id} onClick={() => choose(item)}>
                    {item.title}
                  </button>
                ) : null;
              })
            ) : (
              <p>把想慢慢读的内容放在这里。</p>
            )}
          </details>
          <p className="radio-status" role="status">
            {notice}
          </p>
        </aside>
        <section className="radio-broadcast" aria-label="当前内容">
          <div className="radio-opening">
            <p>不必按年份，也不必赶路。</p>
            <h2>把远方，调到眼前。</h2>
            <span>一篇旧文，一张照片，一段刚刚好的停留。</span>
          </div>
          {failed ? (
            <div className="radio-empty" role="alert">
              <h2>这段旅程还没接上。</h2>
              <p>公开内容暂未加载，请重试或回博客浏览。</p>
              <button type="button" onClick={() => setAttempt((n) => n + 1)}>
                重新接收
              </button>
              <a href="/blog">查看全部文章</a>
            </div>
          ) : !data ? (
            <p role="status" className="radio-empty">
              正在展开沿途的收藏…
            </p>
          ) : current ? (
            <article className={`radio-sheet radio-sheet-${current.kind}`} key={current.id}>
              <div className="radio-sheet-top">
                <span>{current.kind === 'photo' ? '沿途影像' : '随身读本'}</span>
                <span>{current.date.replaceAll('-', ' . ')}</span>
              </div>
              {current.kind === 'photo' ? (
                <RadioPhoto
                  key={sources[current.photo.id] || current.id}
                  item={current}
                  source={sources[current.photo.id]}
                />
              ) : (
                <div className="radio-writing">
                  <span className="radio-paper-stamp" aria-hidden="true">
                    加七
                    <br />
                    手记
                  </span>
                  <p>{current.post.tags.join(' / ')}</p>
                  <h3 className="radio-current-title">{current.title}</h3>
                  <blockquote>{current.post.summary || current.post.excerpt}</blockquote>
                  <div className="radio-paper-rule" aria-hidden="true" />
                </div>
              )}
              <div className="radio-caption">
                <div>
                  {current.kind === 'photo' && (
                    <h3 className="radio-current-title">{current.title}</h3>
                  )}
                  <p>
                    {current.kind === 'photo'
                      ? current.photo.location
                      : `原文约${current.minutes}分钟 · 完整保留`}
                  </p>
                </div>
                <button className="radio-open" type="button" onClick={() => setReader(current)}>
                  {current.kind === 'photo' ? '查看原片' : '阅读全文'}{' '}
                  <span aria-hidden="true">↗</span>
                </button>
              </div>
              <details className="radio-reason">
                <summary>为什么在这一段？</summary>
                <p>
                  {current.reason}。
                  {current.kind === 'post'
                    ? '阅读时长来自原有文章统计，文章未被裁切。'
                    : '日期、地点来自作品原有信息；摄影单独计数。'}
                </p>
              </details>
            </article>
          ) : (
            <div className="radio-empty">
              <h3>这个频段还很安静。</h3>
              <p>换到全波段，或者直接翻阅全部内容。</p>
              <button type="button" onClick={() => tune({ channel: 'all', item: '' })}>
                调到全波段
              </button>
              <a href="/blog">回到文章归档</a>
            </div>
          )}
          {current && (
            <div className="radio-reading-actions">
              <button type="button" onClick={togglePocket}>
                {pocket.includes(current.id) ? '移出口袋' : '放进口袋'}
              </button>
              <button type="button" onClick={shareJourney}>
                分享这段旅程
              </button>
              <div className="radio-page-turn">
                <button
                  type="button"
                  aria-label="上一段"
                  disabled={position === 0}
                  onClick={() => tune({ item: journey.items[position - 1].id })}
                >
                  ←
                </button>
                <span>
                  {position + 1} / {journey.items.length}
                </span>
                <button
                  type="button"
                  aria-label="下一段"
                  disabled={position === journey.items.length - 1}
                  onClick={() => tune({ item: journey.items[position + 1].id })}
                >
                  →
                </button>
              </div>
            </div>
          )}
          {share && (
            <label className="radio-share">
              旅程链接
              <input
                aria-label="旅程链接"
                readOnly
                value={share}
                onFocus={(e) => e.target.select()}
              />
            </label>
          )}
        </section>
        <aside className="radio-programme" aria-label="旅程目录">
          <div className="radio-programme-heading">
            <span>这段旅程</span>
            <span className="radio-edition">{String(state.edition + 1).padStart(2, '0')}</span>
          </div>
          <p className="radio-duration">
            约 {journey.readingMinutes} 分钟文字
            <br />
            {journey.items.filter((i) => i.kind === 'photo').length} 张摄影，随时停留
          </p>
          {journey.overBudget && (
            <p className="radio-budget-note">
              本频道最短文章约{journey.readingMinutes}分钟，已为你保留完整原文。
            </p>
          )}
          <ol className="radio-itinerary">
            {journey.items.map((item, index) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={current?.id === item.id ? 'step' : undefined}
                  onClick={() => tune({ item: item.id })}
                >
                  <span className="radio-sequence">{String(index + 1).padStart(2, '0')}</span>
                  <span>
                    <strong>{item.title}</strong>
                    <small>
                      {item.kind === 'photo'
                        ? item.photo.location
                        : `${item.date.slice(0, 4)} · ${item.minutes}分钟`}
                    </small>
                  </span>
                  <span className="radio-step-mark" aria-hidden="true">
                    {current?.id === item.id ? '◂' : '·'}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <details className="radio-catalog">
            <summary>
              全部内容 <span>{catalog.length}</span>
            </summary>
            <label>
              搜索全部内容
              <input
                type="search"
                aria-label="搜索全部内容"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="标题、标签或地点"
              />
            </label>
            <div>
              {filtered.map((item) => (
                <button type="button" key={item.id} onClick={() => choose(item)}>
                  <small>
                    {item.kind === 'photo' ? '摄影' : '文章'} / {item.date.slice(0, 4)}
                  </small>
                  {item.title}
                </button>
              ))}
              {!filtered.length && <p>没有找到，再换个词试试。</p>}
            </div>
          </details>
        </aside>
      </div>
      <footer className="radio-footer">
        <span>内容来自加七的真实文章与摄影</span>
        <span>随时换台，也随时回到日常。</span>
        <a href="/blog">文章归档</a>
      </footer>
      {reader && <ContentReader key={reader.id} item={reader} close={() => setReader(undefined)} />}
    </main>
  );
}
