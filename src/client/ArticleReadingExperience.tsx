import { useEffect, useMemo, useRef, useState } from 'react';
import type { PublicArticlePayload } from '../shared/types';

export function articleProgress(article: HTMLElement, viewportHeight = window.innerHeight): number {
  const rect = article.getBoundingClientRect();
  const readableDistance = Math.max(1, article.scrollHeight - viewportHeight * 0.55);
  return Math.min(100, Math.max(0, ((-rect.top + viewportHeight * 0.2) / readableDistance) * 100));
}

export function ArticleReadingExperience({ post }: { post: PublicArticlePayload }) {
  const bodyMarkup = useMemo(() => ({ __html: post.html }), [post.html]);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const dialogCloseRef = useRef<HTMLButtonElement>(null);
  const imageTriggerRef = useRef<HTMLImageElement | undefined>(undefined);
  const [activeId, setActiveId] = useState(post.headings[0]?.id ?? '');
  const [progress, setProgress] = useState(0);
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [message, setMessage] = useState('');
  const [focusedImage, setFocusedImage] = useState<{ src: string; alt: string }>();

  useEffect(() => {
    const root = bodyRef.current;
    if (!root) return;
    const updateProgress = () => setProgress(articleProgress(root));
    const onScroll = () => {
      updateProgress();
      setOutlineOpen(false);
    };
    setOutlineOpen(true);
    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateProgress);

    const observer =
      typeof IntersectionObserver === 'undefined'
        ? undefined
        : new IntersectionObserver(
            (entries) => {
              const visible = entries
                .filter((entry) => entry.isIntersecting)
                .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
              if (visible[0]?.target.id) setActiveId(visible[0].target.id);
            },
            { rootMargin: '-18% 0px -68% 0px' },
          );
    post.headings.forEach((heading) => {
      const element = root.querySelector<HTMLElement>(`#${CSS.escape(heading.id)}`);
      if (element) observer?.observe(element);
    });

    const addedButtons: HTMLButtonElement[] = [];
    root.querySelectorAll('pre').forEach((pre) => {
      const codeText = pre.querySelector('code')?.textContent ?? pre.textContent ?? '';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'code-copy-button';
      button.textContent = '复制代码';
      button.setAttribute('aria-label', '复制代码块');
      const copy = async () => {
        try {
          await navigator.clipboard.writeText(codeText);
          button.textContent = '已复制';
          setMessage('代码已复制');
        } catch {
          button.textContent = '复制失败';
          setMessage('无法访问剪贴板，请手动复制代码');
        }
      };
      button.addEventListener('click', copy);
      pre.classList.add('copyable-code');
      pre.append(button);
      addedButtons.push(button);
    });

    const images = [...root.querySelectorAll<HTMLImageElement>('img')];
    const openImage = (image: HTMLImageElement) => {
      imageTriggerRef.current = image;
      setFocusedImage({ src: image.currentSrc || image.src, alt: image.alt || '文章图片' });
    };
    const imageHandlers = images.map((image) => {
      image.tabIndex = 0;
      image.setAttribute('role', 'button');
      image.setAttribute('aria-label', image.alt ? `查看大图：${image.alt}` : '查看文章大图');
      const click = () => openImage(image);
      const keydown = (event: KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openImage(image);
        }
      };
      image.addEventListener('click', click);
      image.addEventListener('keydown', keydown);
      return { image, click, keydown };
    });

    const hashId = decodeURIComponent(window.location.hash.slice(1));
    if (hashId)
      requestAnimationFrame(() =>
        root.querySelector<HTMLElement>(`#${CSS.escape(hashId)}`)?.focus({ preventScroll: false }),
      );

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateProgress);
      observer?.disconnect();
      addedButtons.forEach((button) => button.remove());
      imageHandlers.forEach(({ image, click, keydown }) => {
        image.removeEventListener('click', click);
        image.removeEventListener('keydown', keydown);
      });
    };
  }, [post.html, post.headings]);

  useEffect(() => {
    if (!focusedImage) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogCloseRef.current?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFocusedImage(undefined);
      if (event.key === 'Tab') {
        const controls = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button, [href], [tabindex]:not([tabindex="-1"])',
        );
        if (!controls?.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', keydown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', keydown);
      imageTriggerRef.current?.focus();
    };
  }, [focusedImage]);

  const navigateHeading = (id: string) => {
    const heading = bodyRef.current?.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (!heading) return;
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}${window.location.search}#${encodeURIComponent(id)}`,
    );
    heading.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    });
    heading.focus({ preventScroll: true });
    setActiveId(id);
  };
  const copyHeading = async (id: string) => {
    try {
      const url = new URL(window.location.href);
      url.hash = id;
      await navigator.clipboard.writeText(url.href);
      setMessage('章节链接已复制');
    } catch {
      setMessage('无法访问剪贴板，请从地址栏复制链接');
    }
  };

  const outline = (
    <ol>
      {post.headings.map((heading) => (
        <li
          className={`outline-level-${heading.level} ${activeId === heading.id ? 'active' : ''}`}
          key={heading.id}
        >
          <button onClick={() => navigateHeading(heading.id)}>{heading.text}</button>
          <button
            className="copy-heading-link"
            aria-label={`复制章节链接：${heading.text}`}
            onClick={() => void copyHeading(heading.id)}
          >
            #
          </button>
        </li>
      ))}
    </ol>
  );

  return (
    <>
      <div
        className="reading-progress"
        role="progressbar"
        aria-label="文章阅读进度"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
      >
        <span style={{ width: `${progress}%` }} />
      </div>
      <p className="article-reading-meta">
        约 {post.readingMinutes} 分钟 · {post.wordCount.toLocaleString()} 字
      </p>
      {post.headings.length > 0 && (
        <details className="article-outline-mobile">
          <summary>文章目录</summary>
          {outline}
        </details>
      )}
      <div className={`article-reading-layout ${post.headings.length ? '' : 'without-outline'}`}>
        {post.headings.length > 0 && (
          <div
            className={`article-outline-edge ${outlineOpen ? 'is-open' : ''}`}
            onMouseEnter={() => setOutlineOpen(true)}
            onMouseMove={() => setOutlineOpen(true)}
            onMouseLeave={() => setOutlineOpen(false)}
          >
            <button
              className="article-outline-toggle"
              type="button"
              aria-label="展开文章目录"
              aria-expanded={outlineOpen}
              aria-controls="article-desktop-outline"
              onClick={() => setOutlineOpen(true)}
            >
              目录
            </button>
            <nav id="article-desktop-outline" className="article-outline" aria-label="文章目录">
              <p>文章目录</p>
              {outline}
            </nav>
          </div>
        )}
        <div ref={bodyRef} className="article-body" dangerouslySetInnerHTML={bodyMarkup} />
      </div>
      <p className="sr-status" aria-live="polite">
        {message}
      </p>
      {focusedImage && (
        <div
          className="article-image-dialog"
          role="dialog"
          aria-modal="true"
          aria-label={focusedImage.alt}
          ref={dialogRef}
          tabIndex={-1}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setFocusedImage(undefined);
          }}
        >
          <button
            className="image-dialog-close"
            ref={dialogCloseRef}
            type="button"
            onClick={() => setFocusedImage(undefined)}
          >
            关闭
          </button>
          <img src={focusedImage.src} alt={focusedImage.alt} />
        </div>
      )}
    </>
  );
}
