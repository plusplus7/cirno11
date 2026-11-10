import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../api";
import type {
  GuestPage,
  GuestThread,
  GuestMessage,
} from "../../shared/guestbook";
import { GuestMessageView } from "./Guestbook";
export default function GuestbookAdmin({
  onSessionExpired,
}: {
  onSessionExpired: () => void;
}) {
  const [page, setPage] = useState<
      GuestPage<GuestThread> & { enabled?: boolean }
    >({ items: [] }),
    [reports, setReports] = useState<
      Array<{ messageId: string; threadId: string; createdAt: number }>
    >([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [reply, setReply] = useState<GuestMessage | null>(null),
    [body, setBody] = useState("");
  const replyKey = useRef(crypto.randomUUID());
  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.code === "UNAUTHENTICATED")
      onSessionExpired();
    setError(e instanceof Error ? e.message : "操作未完成。");
  };
  const reload = async (cursor?: string) => {
    setBusy(true);
    setError("");
    try {
      const data = await api.guestbookAdmin<
        GuestPage<GuestThread> & { enabled: boolean }
      >("threads" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""));
      setPage((old) =>
        cursor ? { ...data, items: [...old.items, ...data.items] } : data,
      );
      setReports(await api.guestbookAdmin("reports"));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    void reload();
  }, []);
  const act = async (value: unknown) => {
    setBusy(true);
    setError("");
    try {
      await api.guestbookAdmin("manage", value);
      await reload();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const controls = (m: GuestMessage) => (
    <div className="guest-admin-actions">
      <button
        disabled={busy}
        onClick={() => {
          setReply(m);
          setBody("");
          replyKey.current = crypto.randomUUID();
        }}
      >
        站主回复
      </button>
      {!m.deleted && (
        <button
          className="danger-action"
          disabled={busy}
          onClick={() => {
            if (confirm("删除这条留言正文及署名？"))
              void act({ action: "delete", id: m.id });
          }}
        >
          删除留言
        </button>
      )}
      {!m.owner && (
        <button
          className="danger-action"
          disabled={busy}
          onClick={() => {
            if (confirm("临时封禁此留言来源 7 天？共享网络用户也可能受影响。"))
              void act({ action: "block", id: m.id });
          }}
        >
          临时封禁来源
        </button>
      )}
    </div>
  );
  return (
    <section className="admin-tab-panel guest-admin">
      <h2>留言管理</h2>
      <p>昵称不是身份。删除消息保留回复结构；隐藏讨论会从公开页面移除整帖。</p>
      <div className="guest-admin-actions">
        <button disabled={busy} onClick={() => void reload()}>
          刷新
        </button>
        <button
          className={page.enabled ? "danger-action" : undefined}
          disabled={busy || page.enabled === undefined}
          onClick={() =>
            void act({ action: "enabled", enabled: !page.enabled })
          }
        >
          {page.enabled ? "关闭匿名提交" : "恢复匿名提交"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">正在处理…</p>}
      {reply && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await api.guestbookAdmin("reply", {
                threadId: reply.threadId,
                replyTo: reply.id,
                body,
                idempotencyKey: replyKey.current,
              });
              setReply(null);
              setBody("");
              await reload();
            } catch (e) {
              fail(e);
            } finally {
              setBusy(false);
            }
          }}
        >
          <h3>站主回复 {reply.deleted ? "已删除留言" : reply.nickname}</h3>
          <label htmlFor="owner-reply">回复正文</label>
          <textarea
            id="owner-reply"
            required
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              replyKey.current = crypto.randomUUID();
            }}
            maxLength={2000}
          />
          <button className="primary-action" disabled={busy || [...body].length > 1000}>
            发表站主回复
          </button>
          <button type="button" disabled={busy} onClick={() => setReply(null)}>
            取消
          </button>
        </form>
      )}
      {page.items.map((t) => (
        <article className="guest-thread" key={t.id}>
          <p>
            {t.hidden ? "已隐藏 · " : ""}
            {t.articleKey ? t.source?.title || "原文章已不可访问" : "全站留言"}
          </p>
          <GuestMessageView message={t.root} />
          {controls(t.root)}
          <AdminReplies thread={t} controls={controls} fail={fail} />
          <button
            className={t.hidden ? undefined : "danger-action"}
            disabled={busy}
            onClick={() =>
              void act({ action: "hide", id: t.id, hidden: !t.hidden })
            }
          >
            {t.hidden ? "恢复讨论" : "隐藏整帖"}
          </button>
        </article>
      ))}
      {page.nextCursor && (
        <button disabled={busy} onClick={() => void reload(page.nextCursor)}>
          更早的讨论
        </button>
      )}
      <h3>近期举报</h3>
      {!reports.length && <p>暂无举报。</p>}
      {reports.map((r) => (
        <p key={r.messageId + ":" + r.createdAt}>
          <a href={`/guestbook?thread=${r.threadId}#message-${r.messageId}`}>
            查看被举报留言
          </a>
          <button
            className="danger-action"
            disabled={busy}
            onClick={() => {
              if (confirm("删除被举报留言？"))
                void act({ action: "delete", id: r.messageId });
            }}
          >
            删除
          </button>
          <button
            className="danger-action"
            disabled={busy}
            onClick={() =>
              void act({ action: "hide", id: r.threadId, hidden: true })
            }
          >
            隐藏整帖
          </button>
        </p>
      ))}
    </section>
  );
}

function AdminReplies({
  thread,
  controls,
  fail,
}: {
  thread: GuestThread;
  controls: (m: GuestMessage) => React.ReactNode;
  fail: (e: unknown) => void;
}) {
  const [items, setItems] = useState(thread.replies),
    [cursor, setCursor] = useState<string>(),
    [loaded, setLoaded] = useState(false),
    [busy, setBusy] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    generation.current++;
    setBusy(false);
    setItems(thread.replies);
    setLoaded(false);
    setCursor(undefined);
    return () => {
      generation.current++;
    };
  }, [thread]);
  const load = async () => {
    const current = ++generation.current;
    setBusy(true);
    try {
      const data = await api.guestbookAdmin<GuestPage<GuestMessage>>(
        "replies?" +
          new URLSearchParams({
            threadId: thread.id,
            ...(loaded && cursor ? { cursor } : {}),
          }),
      );
      if (current !== generation.current) return;
      setItems((old) => (loaded ? [...old, ...data.items] : data.items));
      setCursor(data.nextCursor);
      setLoaded(true);
    } catch (e) {
      if (current === generation.current) {
        setItems([]);
        fail(e);
      }
    } finally {
      if (current === generation.current) setBusy(false);
    }
  };
  return (
    <>
      <div className="guest-replies">
        {items.map((m) => (
          <div key={m.id}>
            <GuestMessageView message={m} />
            {controls(m)}
          </div>
        ))}
      </div>
      {((!loaded && thread.replyCount > 3) || (loaded && cursor)) && (
        <button disabled={busy} onClick={() => void load()}>
          {busy ? "读取中…" : "查看更多回复"}
        </button>
      )}
    </>
  );
}
