import { useCallback, useEffect, useId, useRef, useState } from "react";
import type {
  GuestConfig,
  GuestMessage,
  GuestPage,
  GuestThread,
} from "../../shared/guestbook";
import { guestRequest } from "./api";
import { loadTurnstile } from "./turnstile";
import "./guestbook.css";
export function GuestMessageView({
  message,
  onReply,
  onReport,
}: {
  message: GuestMessage;
  onReply?: (m: GuestMessage) => void;
  onReport?: (m: GuestMessage) => void;
}) {
  return (
    <div className="guest-message" id={`message-${message.id}`}>
      {message.deleted ? (
        <p className="guest-muted">该留言已删除</p>
      ) : (
        <>
          <header className="guest-message-meta">
            <strong>{message.nickname}</strong>
            {message.owner && <span className="guest-owner">站主 ✓</span>}
            <time dateTime={new Date(message.createdAt).toISOString()}>
              {new Date(message.createdAt).toLocaleString("zh-CN")}
            </time>
          </header>
          {message.replyTo && (
            <p className="guest-reply-to">
              回复{" "}
              {message.replyTo.deleted
                ? "已删除的留言"
                : message.replyTo.nickname}
            </p>
          )}
          <p className="guest-text">{message.body}</p>
        </>
      )}
      <div className="guest-actions">
        <a
          href={`/guestbook?thread=${encodeURIComponent(message.threadId)}#message-${message.id}`}
        >
          定位讨论
        </a>
        {onReply && (
          <button type="button" onClick={() => onReply(message)}>
            回复
          </button>
        )}
        {!message.deleted && onReport && (
          <button type="button" onClick={() => onReport(message)}>
            举报
          </button>
        )}
      </div>
    </div>
  );
}
function Composer({
  articleKey,
  reply,
  config,
  onCancel,
  onSent,
}: {
  articleKey?: string;
  reply: GuestMessage | null;
  config: GuestConfig | null;
  onCancel: () => void;
  onSent: () => void;
}) {
  const uid = useId(),
    widget = useRef<HTMLDivElement>(null),
    textarea = useRef<HTMLTextAreaElement>(null);
  const [nickname, setNickname] = useState(""),
    [body, setBody] = useState(""),
    [touched, setTouched] = useState(false),
    [token, setToken] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [attempt, setAttempt] = useState(0);
  const key = useRef(crypto.randomUUID()),
    widgetId = useRef<string | undefined>(undefined);
  const context = reply?.id || "";
  const previous = useRef(context);
  const reset = useCallback(() => {
    setToken("");
    if (widgetId.current && window.turnstile)
      window.turnstile.reset(widgetId.current);
  }, []);
  useEffect(() => {
    if (previous.current !== context) {
      key.current = crypto.randomUUID();
      previous.current = context;
      textarea.current?.focus();
    }
  }, [context]);
  useEffect(() => {
    if (!touched || !config?.enabled || !widget.current) return;
    let disposed = false;
    setError("");
    loadTurnstile()
      .then((api) => {
        if (disposed || !widget.current) return;
        widgetId.current = api.render(widget.current, {
          sitekey: config.sitekey,
          action: "guestbook-submit",
          appearance: "interaction-only",
          callback: (value: string) => setToken(value),
          "expired-callback": () => {
            setToken("");
            setError("验证已过期，请重新验证。");
          },
          "error-callback": () => {
            setToken("");
            setError("验证服务未能连接，请重试。");
          },
        });
      })
      .catch((e) => {
        if (!disposed) setError(e.message);
      });
    return () => {
      disposed = true;
      setToken("");
      if (widgetId.current) {
        window.turnstile?.remove(widgetId.current);
        widgetId.current = undefined;
      }
    };
  }, [touched, config?.sitekey, config?.enabled, attempt]);
  return (
    <form
      className="guest-composer"
      onFocusCapture={() => setTouched(true)}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !token || !config?.enabled) return;
        setBusy(true);
        setError("");
        try {
          await guestRequest(
            reply ? `/threads/${reply.threadId}/replies` : "/threads",
            {
              nickname,
              body,
              token,
              idempotencyKey: key.current,
              ...(reply
                ? { replyTo: reply.id }
                : articleKey
                  ? { articleKey }
                  : {}),
            },
          );
          setBody("");
          key.current = crypto.randomUUID();
          onSent();
        } catch (e) {
          setError(e instanceof Error ? e.message : "提交失败，请重试。");
        } finally {
          setBusy(false);
          reset();
        }
      }}
    >
      {reply && <h3>回复 {reply.deleted ? "已删除的留言" : reply.nickname}</h3>}
      <label className="sr-only" htmlFor={`${uid}-body`}>
        留言
      </label>
      <textarea
        ref={textarea}
        id={`${uid}-body`}
        name="body"
        rows={3}
        placeholder="留言"
        required
        maxLength={2000}
        value={body}
        disabled={busy}
        onChange={(e) => {
          setBody(e.target.value);
          key.current = crypto.randomUUID();
        }}
        aria-describedby={`${uid}-count`}
      />
      <p id={`${uid}-count`} className="guest-muted">
        {[...body].length} / 1000 字
      </p>
      <div ref={widget} />
      {!config?.enabled && (
        <p role="status">留言提交暂不可用，已有讨论仍可阅读。</p>
      )}
      {error && <p role="alert">{error} 草稿已保留。</p>}
      <div className="guest-form-actions">
        <div className="guest-submit-row">
          <div className="guest-nickname">
            <label className="sr-only" htmlFor={`${uid}-nickname`}>
              昵称
            </label>
            <input
              id={`${uid}-nickname`}
              name="nickname"
              placeholder="昵称"
              autoComplete="nickname"
              required
              maxLength={60}
              value={nickname}
              disabled={busy}
              onChange={(e) => {
                setNickname(e.target.value);
                key.current = crypto.randomUUID();
              }}
            />
          </div>
          <button
            type="submit"
            disabled={
              busy ||
              !token ||
              !config?.enabled ||
              [...body.trim()].length > 1000 ||
              [...nickname.trim()].length > 30
            }
          >
            {busy ? "正在提交…" : "发表留言"}
          </button>
        </div>
        {touched && config?.enabled && (!token || Boolean(error)) && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setAttempt((a) => a + 1)}
          >
            重新验证
          </button>
        )}
        {reply && (
          <button type="button" disabled={busy} onClick={onCancel}>
            取消回复
          </button>
        )}
      </div>
      <span role="status" className="guest-muted">
        {busy
          ? "正在提交"
          : token
            ? "验证已完成，可以发表"
            : touched && config?.enabled
              ? "正在等待验证"
              : ""}
      </span>
    </form>
  );
}
function Discussion({
  thread,
  onReply,
  onReport,
  focusMessage,
}: {
  thread: GuestThread;
  onReply: (m: GuestMessage) => void;
  onReport: (m: GuestMessage) => void;
  focusMessage?: string;
}) {
  const [replies, setReplies] = useState(thread.replies),
    [cursor, setCursor] = useState<string>(),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    generation.current++;
    setBusy(false);
    setError("");
    setReplies(thread.replies);
    setLoaded(false);
    setCursor(undefined);
    return () => {
      generation.current++;
    };
  }, [thread]);
  const load = async () => {
    const current = ++generation.current;
    setBusy(true);
    setError("");
    try {
      const p = await guestRequest<GuestPage<GuestMessage>>(
        `/threads/${thread.id}/replies?${new URLSearchParams({ ...(loaded && cursor ? { cursor } : {}), ...(focusMessage && !loaded ? { around: focusMessage } : {}) })}`,
      );
      if (current !== generation.current) return;
      setReplies((old) => (loaded ? [...old, ...p.items] : p.items));
      setCursor(p.nextCursor);
      setLoaded(true);
    } catch (e) {
      if (current === generation.current) {
        setReplies([]);
        setError((e as Error).message);
      }
    } finally {
      if (current === generation.current) setBusy(false);
    }
  };
  useEffect(() => {
    if (focusMessage && focusMessage !== thread.root.id) void load();
  }, [focusMessage, thread]);
  useEffect(() => {
    if (focusMessage)
      document
        .getElementById(`message-${focusMessage}`)
        ?.scrollIntoView({ block: "center" });
  }, [replies, focusMessage]);
  return (
    <article className="guest-thread" id={`discussion-${thread.id}`}>
      {thread.articleKey && (
        <p className="guest-source">
          {thread.source ? (
            <a href={thread.source.href}>来自《{thread.source.title}》</a>
          ) : (
            "原文章已不可访问"
          )}
        </p>
      )}
      <GuestMessageView
        message={thread.root}
        onReply={onReply}
        onReport={onReport}
      />
      {replies.length > 0 && (
        <div className="guest-replies">
          {replies.map((m) => (
            <GuestMessageView
              key={m.id}
              message={m}
              onReply={onReply}
              onReport={onReport}
            />
          ))}
        </div>
      )}
      {((!loaded && thread.replyCount > 3) || (loaded && cursor)) && (
        <button
          className="guest-more"
          type="button"
          disabled={busy}
          onClick={() => void load()}
        >
          {busy
            ? "正在读取…"
            : loaded
              ? "更多回复"
              : `展开 ${thread.replyCount} 条回复`}
        </button>
      )}
      {error && (
        <p role="alert">
          {error}
          <button onClick={() => void load()}>重试</button>
        </p>
      )}
    </article>
  );
}
export default function Guestbook({ articleKey }: { articleKey?: string }) {
  const [page, setPage] = useState<GuestPage<GuestThread>>({ items: [] }),
    [config, setConfig] = useState<GuestConfig | null>(null),
    [reply, setReply] = useState<GuestMessage | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [attempt, setAttempt] = useState(0);
  const form = useRef<HTMLDivElement>(null);
  const request = useRef(0);
  const params =
      typeof window === "undefined"
        ? new URLSearchParams()
        : new URLSearchParams(window.location.search),
    threadId = articleKey ? null : params.get("thread");
  const focusMessage =
    typeof window === "undefined"
      ? undefined
      : window.location.hash.match(/^#message-([a-f0-9-]{36})$/)?.[1];
  const reload = useCallback(
    async (more = false) => {
      const generation = ++request.current;
      setBusy(true);
      setError("");
      try {
        const suffix = threadId
          ? `/threads/${encodeURIComponent(threadId)}`
          : `/threads?${new URLSearchParams({ ...(articleKey ? { article: articleKey } : {}), ...(more && page.nextCursor ? { cursor: page.nextCursor } : {}) })}`;
        const next = await guestRequest<GuestPage<GuestThread>>(suffix);
        if (generation !== request.current) return;
        setPage((old) =>
          more ? { ...next, items: [...old.items, ...next.items] } : next,
        );
      } catch (e) {
        if (generation === request.current) {
          setPage({ items: [] });
          setError((e as Error).message);
        }
      } finally {
        if (generation === request.current) setBusy(false);
      }
    },
    [articleKey, threadId, page.nextCursor],
  );
  useEffect(() => {
    void reload();
    guestRequest<GuestConfig>("/config")
      .then(setConfig)
      .catch(() => setConfig(null));
    return () => {
      request.current++;
    };
  }, [articleKey, threadId, attempt]);
  useEffect(() => {
    let last = 0;
    const focus = () => {
      if (Date.now() - last < 30000) return;
      last = Date.now();
      void reload();
      guestRequest<GuestConfig>("/config")
        .then(setConfig)
        .catch(() => {});
    };
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, [reload]);
  const report = async (m: GuestMessage) => {
    if (!window.confirm("确认举报这条留言？")) return;
    try {
      await guestRequest("/reports", { messageId: m.id });
      setNotice("举报已收到，将由站主处理。");
    } catch (e) {
      setNotice((e as Error).message);
    }
  };
  return (
    <section
      className={`guestbook ${articleKey ? "guestbook-article" : "page"}`}
      aria-label={articleKey ? "文章留言" : "全站留言板"}
    >
      <header className="guest-heading">
        {articleKey ? (
          <h2>文章留言</h2>
        ) : (
          <>
            <p className="eyebrow">沿途的声音</p>
            <h1>留言板</h1>
            <p>读到这里，留一句话吧。</p>
          </>
        )}
        {!articleKey && (
          <p className="guest-muted">
            关于文章的讨论与路过的问候，都留在这里。
          </p>
        )}
        {articleKey ? (
          <a href="/guestbook">看看全站留言 →</a>
        ) : (
          threadId && <a href="/guestbook">返回全部留言 →</a>
        )}
      </header>
      <div ref={form}>
        <Composer
          articleKey={articleKey}
          reply={reply}
          config={config}
          onCancel={() => setReply(null)}
          onSent={() => {
            setReply(null);
            setNotice("留言已发表。");
            void reload();
          }}
        />
      </div>
      <div role="status">{notice}</div>
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button onClick={() => setAttempt((a) => a + 1)}>重试读取</button>
        </div>
      )}
      {busy && <p role="status">正在读取留言…</p>}
      {!busy && !error && !page.items.length && (
        <p className="guest-empty">还没有留言，写下第一句话吧。</p>
      )}
      <div className="guest-discussions">
        {page.items.map((t) => (
          <Discussion
            key={t.id}
            thread={t}
            focusMessage={focusMessage}
            onReply={(m) => {
              setReply(m);
              form.current?.scrollIntoView({ block: "center" });
            }}
            onReport={(m) => void report(m)}
          />
        ))}
      </div>
      {page.nextCursor && (
        <button type="button" disabled={busy} onClick={() => void reload(true)}>
          更早的留言
        </button>
      )}
    </section>
  );
}
