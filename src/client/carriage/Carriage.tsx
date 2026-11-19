import { useOpeningFrame, useInitialScene, useDecorativeAssets } from './useDecorativeAssets';
import { interior, lake as scenery, roomData, forgetRoomData } from './loading';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { PhotoEntry, PublicArticlePayload, SiteData } from '../../shared/types';
import { isDedicatedLabProject } from '../../shared/labProjects';
import { cartridgeHref, groupPlacements } from '../../shared/carriage';
import type { CarriagePlacement, CarriageTarget } from '../../shared/carriage';
import { loadArticlePayload } from '../publicRouting';
import {
  focusedPhotoUrl,
  initialPhotoImageStage,
  nextPhotoImageStage,
  photoImageSource,
} from '../photoImage';
import './carriage.css';
import { SceneObject } from './SceneObject';
import { WallMap } from './WallMap';
import { AntiqueAtlas } from './AntiqueAtlas';
import { MapPoint } from './MapPoint';
import { resolvePublicTravelPoints } from '../../shared/carriageTrips';
import { resolveCarriageScene } from '../../shared/carriageScene';
import type { CarriageScene, CarriageSceneObject } from '../../shared/carriageScene';

type View = 'scene' | 'books' | 'photos' | 'games' | 'map';

export default function Carriage({ data }: { data: SiteData }) {
  const [scene, setScene] = useState<CarriageScene>();
  const [sceneStatus, setSceneStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [sceneAttempt, setSceneAttempt] = useState(0);
  const [collection, setCollection] = useState<{
    id: string;
    label: string;
    targets: CarriageTarget[];
  }>();
  const [view, setView] = useState<View>('scene');
  const [hidden, setHidden] = useState(document.hidden);
  const [artFailed, setArtFailed] = useState(false);
  const [slug, setSlug] = useState<string>();
  const selections = useRef<Record<string, string>>({});
  function selectSlug(value: string, scope = collection?.id || 'all') {
    selections.current[scope] = value;
    setSlug(value);
  }
  const [mapArticle, setMapArticle] = useState<string>();
  const [photo, setPhoto] = useState<PhotoEntry>();
  const [rawPlacements, setRawPlacements] = useState<CarriagePlacement[]>([]);
  const [placements, setPlacements] = useState<CarriagePlacement[]>([]);
  const [mapStatus, setMapStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [mapAttempt, setMapAttempt] = useState(0);
  const [point, setPoint] = useState<CarriagePlacement>();
  const sceneFocus = useRef<HTMLButtonElement | null>(null);
  const photoFocus = useRef<HTMLElement | null>(null);
  const mapFocus = useRef<HTMLElement | null>(null);
  const mapBack = useRef<HTMLButtonElement>(null);
  const {
    ready: openingReady,
    failed: openingFailed,
    attempt: openingAttempt,
    retry: retryOpening,
  } = useOpeningFrame();
  const initialScene = useInitialScene(
    sceneStatus === 'ready' && mapStatus === 'ready' && openingReady && !artFailed,
  );
  const initialReady = initialScene.ready;
  const decorative = useDecorativeAssets(
    initialReady,
    hidden || view !== 'scene' || Boolean(photo),
  );
  useEffect(() => {
    if (mapArticle) mapBack.current?.focus();
  }, [mapArticle]);
  const heading = useRef<HTMLHeadingElement>(null);
  const posts = [...data.posts].sort((a, b) => b.date.localeCompare(a.date));
  const photos = data.photos.filter((p) => p.published);
  const visiblePosts = collection
    ? posts.filter((p) => collection.targets.some((t) => t.kind === 'post' && t.slug === p.slug))
    : posts;
  const visiblePhotos = collection
    ? photos.filter((p) => collection.targets.some((t) => t.kind === 'photo' && t.id === p.id))
    : photos;
  const games = data.labTools.filter((tool) => tool.enabled && !isDedicatedLabProject(tool));
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  useEffect(() => {
    if (view === 'scene') sceneFocus.current?.focus();
    else heading.current?.focus();
  }, [view]);
  const closeView = () => {
    setView('scene');
    setMapArticle(undefined);
  };
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || photo) return;
      if (mapArticle) {
        setMapArticle(undefined);
        requestAnimationFrame(() => mapFocus.current?.focus());
      } else closeView();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [photo, mapArticle]);
  useEffect(() => {
    if (mapStatus === 'ready') return;
    let active = true;
    setMapStatus('loading');
    roomData('/data/carriage.json')
      .then((items) => {
        if (active) {
          const resolved = resolvePublicTravelPoints(items, data);
          const grouped = groupPlacements(resolved);
          setRawPlacements(resolved);
          setPlacements(grouped);
          setMapStatus('ready');
        }
      })
      .catch(() => {
        if (active) setMapStatus('error');
      });
    return () => {
      active = false;
    };
  }, [mapAttempt]);
  useEffect(() => {
    let active = true;
    setSceneStatus('loading');
    roomData('/data/carriage-scene.json')
      .then((value) => resolveCarriageScene(value, data))
      .then((value) => {
        if (active) {
          setScene(value);
          setSceneStatus('ready');
        }
      })
      .catch(() => {
        if (active) setSceneStatus('error');
      });
    return () => {
      active = false;
    };
  }, [data, sceneAttempt]);
  function activateObject(object: CarriageSceneObject, source: HTMLButtonElement) {
    sceneFocus.current = source;
    if (object.action.kind === 'blog') {
      window.location.assign('/');
      return;
    }
    setCollection(undefined);
    const action = object.action;
    if (action.kind === 'post') {
      selectSlug(action.slug, 'all');
      setView('books');
    } else if (action.kind === 'photo') {
      const target = photos.find((p) => p.id === action.id);
      if (target) openPhoto(target, source);
    } else if (action.kind === 'collection') {
      setCollection({ id: object.id, label: object.label, targets: action.targets });
      if (action.content === 'posts') {
        const targets = action.targets.filter(
          (t): t is Extract<CarriageTarget, { kind: 'post' }> => t.kind === 'post',
        );
        const remembered = selections.current[object.id];
        const next = targets.some((t) => t.slug === remembered) ? remembered : targets[0]?.slug;
        if (next) selectSlug(next, object.id);
      }
      setView(action.content === 'posts' ? 'books' : 'photos');
    } else setView(action.kind === 'map' ? 'map' : 'games');
  }
  function openPhoto(p: PhotoEntry, source: HTMLElement) {
    photoFocus.current = source;
    setPhoto(p);
  }
  function closePhoto() {
    setPhoto(undefined);
    requestAnimationFrame(() => photoFocus.current?.focus());
  }
  function openTarget(t: CarriageTarget, source: HTMLElement) {
    if (t.kind === 'post') {
      mapFocus.current = source;
      setMapArticle(t.slug);
    } else {
      const p = photos.find((p) => p.id === t.id);
      if (p) openPhoto(p, source);
    }
  }
  const targetTitle = (t: CarriageTarget) =>
    t.kind === 'post'
      ? data.posts.find((p) => p.slug === t.slug)?.title
      : photos.find((p) => p.id === t.id)?.title;
  const title =
    collection?.label ||
    (view === 'books'
      ? '书柜'
      : view === 'photos'
        ? '照片墙'
        : view === 'games'
          ? '卡带盒'
          : '沿途的记忆');
  return (
    <div
      className="carriage"
      style={{ '--scene-backdrop': `url(${interior})` } as CSSProperties}
      data-map-status={mapStatus}
      data-initial-ready={initialReady}
      data-paused={hidden || view !== 'scene' || Boolean(photo)}
    >
      <section className="carriage-scene" hidden={view !== 'scene'} aria-label="旅行车厢">
        <h1 className="carriage-sr-only">加七的旅行车厢</h1>
        <div
          className={`carriage-artboard ${artFailed ? 'art-unavailable' : ''}`}
          style={
            {
              '--scene-ratio': scene ? scene.canvas.width / scene.canvas.height : 1670 / 941,
            } as CSSProperties
          }
        >
          <div className="carriage-sway">
            <div className="carriage-ride">
              <div className="carriage-window" aria-hidden="true">
                <div className="carriage-landscape">
                  <div className="carriage-landscape-panel">
                    <img
                      fetchPriority="high"
                      key={openingAttempt}
                      className="carriage-scenery-lake"
                      src={scenery}
                      alt=""
                    />
                    {decorative.snow && (
                      <img className="carriage-scenery-snow" src={decorative.snow} alt="" />
                    )}
                    {decorative.sea && (
                      <img className="carriage-scenery-sea" src={decorative.sea} alt="" />
                    )}
                  </div>
                </div>
                <div className="carriage-telegraph">
                  <svg viewBox="0 0 160 600" preserveAspectRatio="none" focusable="false">
                    <defs>
                      <linearGradient id="rail-mast-ink">
                        <stop stopColor="#44372e" />
                        <stop offset=".45" stopColor="#796853" />
                        <stop offset="1" stopColor="#453b31" />
                      </linearGradient>
                    </defs>
                    <path fill="url(#rail-mast-ink)" d="M68 35 L90 35 L103 600 L55 600 Z" />
                    <path fill="#4a4035" d="M62 38 L96 38 L93 28 L65 28 Z" />
                    <path stroke="#594b3b" strokeWidth="12" d="M5 100 H153 M18 156 H142" />
                    <path
                      stroke="#645440"
                      strokeWidth="6"
                      d="M14 103 L76 210 L148 103 M28 160 L76 242 L132 160"
                      fill="none"
                    />
                    <path
                      stroke="#b7b4a0"
                      strokeWidth="10"
                      d="M18 73 V98 M48 73 V98 M110 73 V98 M140 73 V98 M31 131 V153 M125 131 V153"
                    />
                    <path
                      stroke="#ded2ae"
                      strokeWidth="3"
                      d="M12 76 H24 M42 76 H54 M104 76 H116 M134 76 H146 M25 134 H37 M119 134 H131"
                    />
                    <path
                      stroke="#302f29"
                      strokeWidth="3"
                      d="M64 280 H94 M62 370 H96 M60 460 H98"
                    />
                  </svg>
                </div>
              </div>
              {!artFailed && (
                <img
                  key={openingAttempt}
                  fetchPriority="high"
                  decoding="async"
                  className="carriage-interior"
                  src={interior}
                  alt="红狼加七靠近桌边，只露出上半身，戴着纯色口水巾，带着放松的浅笑看向侧面大窗户。身后挂着标有红点的世界地图和错落的真实摄影，桌上与书架摆着内容相关的收藏。"
                  onError={() => setArtFailed(true)}
                />
              )}
              {!artFailed && (
                <>
                  {decorative.eye && (
                    <img
                      className="carriage-character-blink"
                      src={decorative.eye}
                      alt=""
                      aria-hidden="true"
                    />
                  )}
                  <img
                    className="carriage-character-hair"
                    src={interior}
                    alt=""
                    aria-hidden="true"
                  />
                </>
              )}
              {(openingReady || openingFailed || artFailed) &&
                sceneStatus === 'ready' &&
                scene?.objects.map((object) =>
                  object.asset === 'map' ? (
                    <WallMap
                      key={`${object.id}-${initialScene.attempt}`}
                      object={object}
                      points={rawPlacements}
                      activate={activateObject}
                    />
                  ) : (
                    <SceneObject
                      key={`${object.id}-${initialScene.attempt}`}
                      object={object}
                      photos={photos}
                      activate={activateObject}
                      onArtworkChange={initialScene.refresh}
                    />
                  ),
                )}
            </div>
          </div>
        </div>
        {(sceneStatus === 'loading' || (!openingReady && !openingFailed && !artFailed)) && (
          <p className="carriage-scene-status" role="status">
            正在整理桌上的收藏… <a href="/blog">前往旧博客</a>
          </p>
        )}
        {openingFailed && (
          <p className="carriage-scene-status carriage-opening-error" role="alert">
            窗景暂时未能完整加载，仍可浏览收藏。
            <button
              onClick={() => {
                setArtFailed(false);
                retryOpening();
              }}
            >
              重试画面
            </button>{' '}
            <a href="/">回到主页</a>
          </p>
        )}
        {initialScene.failed && (
          <p className="carriage-scene-status" role="alert">
            部分收藏图片暂时未能加载，仍可打开内容。
            <button onClick={initialScene.retry}>重试收藏图片</button> <a href="/">回到主页</a>
          </p>
        )}
        {sceneStatus === 'error' && (
          <p className="carriage-scene-status" role="alert">
            布置暂时未能加载。
            <button
              onClick={() => (
                forgetRoomData('/data/carriage-scene.json'),
                setSceneAttempt((n) => n + 1)
              )}
            >
              重试布置
            </button>{' '}
            <a href="/blog">查看文章</a>
          </p>
        )}
        {sceneStatus === 'ready' &&
          !scene?.objects.some((object) => object.action.kind === 'blog') && (
            <p className="carriage-scene-status">
              收藏正在更新。<a href="/blog">前往旧博客</a>
            </p>
          )}
      </section>
      <section hidden={view === 'scene'} className="carriage-workspace" aria-label={title}>
        <div className="carriage-workspace-header">
          <div>
            <p>加七的旅行车厢</p>
            <h1 ref={heading} tabIndex={-1}>
              {title}
            </h1>
          </div>
          <button onClick={closeView}>
            返回车厢 <span aria-hidden="true">×</span>
          </button>
        </div>
        {/* Keep each workspace mounted after first opening to preserve scroll and selection. */}
        <div hidden={view !== 'books'} className="carriage-books-layout">
          <nav className="carriage-shelves" aria-label="书脊目录">
            {visiblePosts.length ? (
              visiblePosts.map((p, i) => (
                <button
                  key={p.slug}
                  className={`carriage-book book-tone-${i % 5}`}
                  aria-current={slug === p.slug ? 'true' : undefined}
                  onClick={() => selectSlug(p.slug)}
                >
                  <span>{p.title}</span>
                </button>
              ))
            ) : (
              <p>
                书柜暂时还没有公开文章。<a href="/blog">去旧博客看看</a>
              </p>
            )}
            <small>往下翻，是更早的记录。</small>
          </nav>
          {slug && <Reader slug={slug} data={data} />}
        </div>
        <div hidden={view !== 'photos'} className="carriage-photo-spread">
          {visiblePhotos.length ? (
            visiblePhotos.map((p, i) => (
              <button
                key={p.id}
                className="carriage-photo"
                style={{ '--tilt': `${i % 2 ? 1.2 : -1}deg` } as CSSProperties}
                onClick={(e) => openPhoto(p, e.currentTarget)}
              >
                <Thumbnail photo={p} />
                <span>
                  <strong>{p.title}</strong>
                  <small>{[p.location, p.date].filter(Boolean).join(' / ')}</small>
                </span>
              </button>
            ))
          ) : (
            <p>照片墙还在等待第一张公开照片。</p>
          )}
        </div>
        <div hidden={view !== 'games'} className="carriage-cartridges">
          {games.length ? (
            games.map((g, i) => (
              <a
                className={`carriage-cartridge cartridge-tone-${i % 3}`}
                key={g.id}
                href={cartridgeHref(g)}
                style={{ '--tilt': `${[-4, 3, -2][i % 3]}deg` } as CSSProperties}
              >
                <div className="cartridge-grip" />
                <div className="cartridge-sticker">
                  <strong>{g.name}</strong>
                  <p>{g.description}</p>
                  {g.imageUrl && (
                    <img
                      src={g.imageUrl}
                      alt=""
                      loading="lazy"
                      onError={(event) => {
                        event.currentTarget.hidden = true;
                      }}
                    />
                  )}
                </div>
                <span>打开作品 ↗</span>
              </a>
            ))
          ) : (
            <p>卡带盒里暂时没有公开作品。</p>
          )}
        </div>
        <div hidden={view !== 'map'} className="carriage-map-workspace">
          {mapArticle && (
            <div className="carriage-map-reader">
              <button
                ref={mapBack}
                onClick={() => {
                  setMapArticle(undefined);
                  requestAnimationFrame(() => mapFocus.current?.focus());
                }}
              >
                ← 返回地图
              </button>
              <Reader slug={mapArticle} data={data} />
            </div>
          )}
          <div className="carriage-map-layer" hidden={Boolean(mapArticle)}>
            <div className="carriage-map">
              {view === 'map' && <AntiqueAtlas />}
              {placements.map((p) => (
                <MapPoint
                  key={p.id}
                  point={p}
                  contentTitle={[
                    ...(p.visits?.map((v) => [v.title, v.date].filter(Boolean).join(' · ')) || []),
                    ...p.targets.map(targetTitle),
                  ]
                    .filter(Boolean)
                    .join('、')}
                  selected={point?.id === p.id}
                  activate={(source) => {
                    setPoint(p);
                    if (p.targets.length === 1 && !p.visits?.length)
                      openTarget(p.targets[0], source);
                  }}
                />
              ))}
            </div>
            <aside className="carriage-map-legend">
              <p>从一个地方，重访一段记忆。</p>
              <p className="carriage-map-note">墨卡托投影 · 点位代表相关地点，不是精确拍摄位置。</p>
              {mapStatus === 'loading' && <p role="status">正在摊开地图…</p>}
              {mapStatus === 'error' && (
                <p role="alert">
                  地图点位未能加载。
                  <button
                    onClick={() => {
                      forgetRoomData('/data/carriage.json');
                      setMapAttempt((n) => n + 1);
                    }}
                  >
                    重试
                  </button>
                </p>
              )}
              {mapStatus === 'ready' && !placements.length && (
                <p>
                  暂时没有标注地点。<a href="/blog">前往旧博客</a>
                </p>
              )}
              <div className="carriage-targets">
                {(point ? [point] : placements).map((p) => (
                  <div key={p.id}>
                    {p.visits?.map((visit) => (
                      <p key={visit.id} className="carriage-visit">
                        <small>出行记录</small>
                        <strong>{visit.title}</strong>
                        {visit.date && <time dateTime={visit.date}>{visit.date}</time>}
                      </p>
                    ))}
                    {p.targets.map((t, i) => (
                      <button key={`${p.id}-${i}`} onClick={(e) => openTarget(t, e.currentTarget)}>
                        <small>{t.kind === 'post' ? '文章' : '照片'}</small>
                        {targetTitle(t)}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
              {point && <button onClick={() => setPoint(undefined)}>查看所有地点</button>}
              <a
                className="carriage-map-credit"
                href="https://www.naturalearthdata.com/about/terms-of-use/"
                target="_blank"
                rel="noreferrer"
              >
                底图：Natural Earth · 公有领域
              </a>
            </aside>
          </div>
        </div>
      </section>
      {photo && <PhotoDialog photo={photo} onClose={closePhoto} />}
    </div>
  );
}

export function Reader({ slug, data }: { slug: string; data: SiteData }) {
  const [payload, setPayload] = useState<PublicArticlePayload>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const summary = data.posts.find((p) => p.slug === slug);
  useEffect(() => {
    let active = true;
    setFailed(false);
    setPayload(undefined);
    loadArticlePayload(slug)
      .then((p) => {
        if (active) setPayload(p);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [slug, attempt]);
  const current = payload?.slug === slug ? payload : undefined;
  return (
    <article className="carriage-reader">
      <header>
        <p>{summary?.date}</p>
        <h2>{summary?.title}</h2>
        <a href={`/blog/${encodeURIComponent(slug)}`}>在旧博客中阅读 ↗</a>
      </header>
      {failed ? (
        <p role="alert">
          文章暂时未能加载。
          <button onClick={() => setAttempt((n) => n + 1)}>重试</button>
        </p>
      ) : current ? (
        <div className="article-body" dangerouslySetInnerHTML={{ __html: current.html }} />
      ) : (
        <p role="status">正在取出这篇文章…</p>
      )}
    </article>
  );
}

function Thumbnail({ photo }: { photo: PhotoEntry }) {
  const [stage, setStage] = useState(() => initialPhotoImageStage(photo));
  const src = photoImageSource(photo, stage);
  return src ? (
    <img
      src={src}
      alt={photo.title}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setStage((s) => nextPhotoImageStage(photo, s))}
    />
  ) : (
    <span className="carriage-image-missing">图片暂不可用</span>
  );
}
function PhotoDialog({ photo, onClose }: { photo: PhotoEntry; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      className="carriage-photo-dialog"
      ref={dialog}
      aria-label={photo.title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <button autoFocus onClick={onClose} aria-label="关闭照片">
        关闭 ×
      </button>
      {failed ? (
        <p role="alert">原图暂不可用。</p>
      ) : (
        <img
          src={focusedPhotoUrl(photo)}
          alt={photo.title}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      )}
      <div>
        <strong>{photo.title}</strong>
        <p>{[photo.location, photo.date].filter(Boolean).join(' / ')}</p>
      </div>
    </dialog>
  );
}
