import { useEffect, useRef, useState } from 'react';
import type { RadioItem } from '../../shared/readingRadio';
import type { PublicArticlePayload } from '../../shared/types';
import { validateArticlePayload } from '../../shared/validation';

/** Native modal owns focus; article HTML is the existing public sanitised payload. */
export function ContentReader({ item, close }: { item: RadioItem; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [post, setPost] = useState<PublicArticlePayload>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [imageReady, setImageReady] = useState(false);
  useEffect(() => {
    const trigger = document.activeElement;
    const node = dialog.current!;
    node.showModal();
    return () => {
      node.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setPost(undefined);
    setFailed(false);
    setImageReady(false);
    if (item.kind === 'post')
      fetch(`/data/posts/${encodeURIComponent(item.post.slug)}.json`, { signal: controller.signal })
        .then((r) => {
          if (!r.ok) throw Error();
          return r.json();
        })
        .then((raw) => {
          const value = validateArticlePayload(raw);
          if (value.slug !== item.post.slug) throw Error('Article identity mismatch');
          if (!controller.signal.aborted) setPost(value);
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    return () => controller.abort();
  }, [item.id, attempt]);
  const canonical =
    item.kind === 'post' ? `/blog/${encodeURIComponent(item.post.slug)}` : '/photos';
  return (
    <dialog
      className={`radio-reader ${item.kind === 'photo' ? 'radio-reader-photo' : ''}`}
      ref={dialog}
      aria-labelledby="radio-reader-title"
      onCancel={close}
      onClose={close}
    >
      <header>
        <span>沿途读本 / {item.date}</span>
        <button type="button" onClick={close} aria-label="关闭阅读">
          合上读本 <span aria-hidden="true">×</span>
        </button>
      </header>
      <div className="radio-reader-scroll">
        <div className="radio-reader-heading">
          <p>{item.kind === 'post' ? item.post.tags.join(' / ') : item.photo.location}</p>
          <h2 id="radio-reader-title">{item.title}</h2>
          <a href={canonical}>{item.kind === 'post' ? '在博客中阅读原文' : '前往摄影归档'} ↗</a>
        </div>
        {failed ? (
          <div className="radio-reader-error" role="alert">
            <p>
              {item.kind === 'post' ? '原文暂未取出。' : '原片暂未取出。'}{' '}
              内容仍保留在原来的归档中。
            </p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)}>
              重试读取
            </button>
            <a href={canonical}>打开原归档</a>
          </div>
        ) : item.kind === 'post' ? (
          post ? (
            <div className="article-body" dangerouslySetInnerHTML={{ __html: post.html }} />
          ) : (
            <p role="status">正在取出完整原文…</p>
          )
        ) : (
          <figure>
            <img
              key={attempt}
              src={item.photo.imageUrl}
              alt={item.title}
              onLoad={() => setImageReady(true)}
              onError={() => setFailed(true)}
            />
            {!imageReady && <p role="status">正在取出原片…</p>}
            <figcaption>
              {item.photo.location} · {item.date}
            </figcaption>
          </figure>
        )}
      </div>
    </dialog>
  );
}
