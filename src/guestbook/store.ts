import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import type { GuestMessage, GuestPage, GuestThread } from "../shared/guestbook";
import { GuestError, bad, type Submission } from "./validation";
const day = 86400000;
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
interface Row {
  id: string;
  thread_id: string;
  nickname: string;
  body: string;
  created_at: number;
  owner: number;
  deleted: number;
  reply_to: string | null;
  article_key: string | null;
  hidden: number;
  source_hash: string | null;
}
interface StoreOptions {
  maxMessages?: number;
  minFreeBytes?: number;
  now?: () => number;
  maxBytes?: number;
}
export class GuestbookStore {
  readonly db: Database.Database;
  private now: () => number;
  private nextCleanup = 0;
  constructor(
    readonly root: string,
    private options: StoreOptions = {},
  ) {
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    fs.chmodSync(root, 0o700);
    const file = path.join(root, "guestbook.sqlite");
    if (fs.existsSync(file) && fs.lstatSync(file).isSymbolicLink())
      throw new Error("Unsafe database path");
    const existing = fs.existsSync(file) && fs.statSync(file).size > 0;
    this.db = new Database(file, { timeout: 200 });
    fs.chmodSync(file, 0o600);
    this.now = options.now || Date.now;
    this.db.pragma("foreign_keys=ON");
    this.db.pragma("journal_mode=WAL");
    this.db.pragma("wal_autocheckpoint=128");
    this.db.pragma("journal_size_limit=4194304");
    const version = this.db.pragma("user_version", { simple: true }) as number;
    if (version > 1) throw new Error("Unsupported database version");
    if (existing && version === 0) {
      const target = path.join(root, "pre-v1.sqlite");
      if (fs.existsSync(target))
        throw new Error(
          "Migration backup already exists; operator review required",
        );
      this.db.prepare("VACUUM INTO ?").run(target);
      fs.chmodSync(target, 0o600);
    }
    this.db
      .transaction(() =>
        this.db
          .exec(`CREATE TABLE IF NOT EXISTS threads(id TEXT PRIMARY KEY,article_key TEXT,created_at INTEGER NOT NULL,hidden INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,thread_id TEXT NOT NULL REFERENCES threads(id),reply_to TEXT REFERENCES messages(id),nickname TEXT NOT NULL,body TEXT NOT NULL,created_at INTEGER NOT NULL,owner INTEGER NOT NULL DEFAULT 0,deleted INTEGER NOT NULL DEFAULT 0,source_hash TEXT);
CREATE INDEX IF NOT EXISTS thread_article ON threads(article_key,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS thread_order ON threads(created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS message_thread ON messages(thread_id,created_at,id);
CREATE TABLE IF NOT EXISTS keys(key_hash TEXT PRIMARY KEY,payload_hash TEXT NOT NULL,message_id TEXT NOT NULL REFERENCES messages(id),created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS events(source_hash TEXT NOT NULL,kind TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS event_source ON events(kind,source_hash,created_at);
CREATE INDEX IF NOT EXISTS event_time ON events(created_at);
CREATE TABLE IF NOT EXISTS request_buckets(source_hash TEXT NOT NULL,kind TEXT NOT NULL,window INTEGER NOT NULL,count INTEGER NOT NULL,PRIMARY KEY(source_hash,kind,window));
CREATE INDEX IF NOT EXISTS request_expiry ON request_buckets(window);
CREATE TABLE IF NOT EXISTS blocks(source_hash TEXT PRIMARY KEY,expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reports(message_id TEXT NOT NULL REFERENCES messages(id),source_hash TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(message_id,source_hash));
CREATE TABLE IF NOT EXISTS audit(action TEXT NOT NULL,target TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY CHECK(id=1),enabled INTEGER NOT NULL);
INSERT OR IGNORE INTO settings VALUES(1,1);PRAGMA user_version=1;`),
      )
      .immediate();
    const pages = Math.floor(
      (options.maxBytes || 128 * 1024 * 1024) /
        (this.db.pragma("page_size", { simple: true }) as number),
    );
    this.db.pragma(`max_page_count=${pages}`);
  }
  close() {
    if (this.db.open) this.db.close();
  }
  consumeRequest(source: string, write: boolean) {
    this.cleanup(this.now());
    this.db
      .transaction(() => {
        const now = this.now(),
          window = Math.floor(now / 60000),
          kind = write ? "write" : "read";
        this.db
          .prepare("DELETE FROM request_buckets WHERE window<?")
          .run(window - 1);
        const update = this.db.prepare(
          "INSERT INTO request_buckets VALUES(?,?,?,1) ON CONFLICT(source_hash,kind,window) DO UPDATE SET count=count+1",
        );
        for (const [address, max] of [
          [source, write ? 10 : 120],
          ["*", write ? 120 : 1200],
        ] as const) {
          const prior = this.db
            .prepare(
              "SELECT count FROM request_buckets WHERE source_hash=? AND kind=? AND window=?",
            )
            .get(address, kind, window) as { count: number } | undefined;
          if ((prior?.count || 0) >= max)
            throw new GuestError(429, "RATE_LIMITED");
          update.run(address, kind, window);
        }
      })
      .immediate();
  }
  enabled() {
    return Boolean(
      (
        this.db.prepare("SELECT enabled FROM settings WHERE id=1").get() as {
          enabled: number;
        }
      ).enabled,
    );
  }
  private cleanup(now: number) {
    if (now < this.nextCleanup) return;
    this.db
      .transaction(() => {
        this.db.prepare("DELETE FROM keys WHERE created_at<?").run(now - day);
        this.db.prepare("DELETE FROM events WHERE created_at<?").run(now - day);
        this.db
          .prepare("UPDATE messages SET source_hash=NULL WHERE created_at<?")
          .run(now - day);
        this.db.prepare("DELETE FROM blocks WHERE expires_at<=?").run(now);
        this.db
          .prepare("DELETE FROM reports WHERE created_at<?")
          .run(now - 30 * day);
        this.db
          .prepare("DELETE FROM audit WHERE created_at<?")
          .run(now - 90 * day);
      })
      .immediate();
    this.nextCleanup = now + 60000;
  }
  private capacity() {
    const stat = fs.statfsSync(this.root);
    if (
      Number(stat.bavail) * Number(stat.bsize) <
      (this.options.minFreeBytes ?? 0)
    )
      throw new GuestError(503, "STORAGE_UNAVAILABLE");
  }
  private rate(source: string, kind: string, max: number, since: number) {
    const count = (
      this.db
        .prepare(
          "SELECT COUNT(*) n FROM events WHERE kind=? AND source_hash=? AND created_at>=?",
        )
        .get(kind, source, since) as { n: number }
    ).n;
    if (count >= max) throw new GuestError(429, "RATE_LIMITED");
  }
  guard(source: string, kind = "write") {
    if (!this.enabled()) throw new GuestError(503, "SUBMISSIONS_CLOSED");
    if (
      this.db
        .prepare("SELECT 1 FROM blocks WHERE source_hash=? AND expires_at>?")
        .get(source, this.now())
    )
      throw new GuestError(403, "SOURCE_BLOCKED");
    this.capacity();
    if (kind === "write") {
      const now = this.now();
      this.rate(source, "write", 2, now - 60000);
      this.rate(source, "write", 10, now - 3600000);
      this.rate("*", "write", 20, now - 60000);
      this.rate("*", "write", 1000, now - day);
    }
  }
  thread(id: string, includeHidden = false): Row {
    const row = this.db.prepare("SELECT * FROM threads WHERE id=?").get(id) as
      | Row
      | undefined;
    if (!row || (!includeHidden && row.hidden))
      throw new GuestError(404, "NOT_FOUND");
    return row;
  }
  message(id: string): Row {
    const row = this.db
      .prepare(
        "SELECT m.*,t.article_key,t.hidden FROM messages m JOIN threads t ON t.id=m.thread_id WHERE m.id=?",
      )
      .get(id) as Row | undefined;
    if (!row) throw new GuestError(404, "NOT_FOUND");
    return row;
  }
  private dto(r: Row): GuestMessage {
    const target = r.reply_to ? this.message(r.reply_to) : null;
    return {
      id: r.id,
      threadId: r.thread_id,
      nickname: r.deleted ? "" : r.nickname,
      body: r.deleted ? "" : r.body,
      createdAt: r.created_at,
      owner: !r.deleted && Boolean(r.owner),
      deleted: Boolean(r.deleted),
      ...(target
        ? {
            replyTo: {
              id: target.id,
              nickname: target.deleted ? "" : target.nickname,
              deleted: Boolean(target.deleted),
            },
          }
        : {}),
    };
  }
  private key(data: Submission, threadId?: string) {
    return {
      key: digest(data.idempotencyKey),
      payload: digest(
        JSON.stringify([
          threadId || null,
          data.articleKey || null,
          data.replyTo || null,
          data.nickname,
          data.body,
        ]),
      ),
    };
  }
  retry(data: Submission, threadId?: string): GuestMessage | undefined {
    const key = this.key(data, threadId);
    const row = this.db
      .prepare("SELECT * FROM keys WHERE key_hash=? AND created_at>=?")
      .get(key.key, this.now() - day) as
      | { payload_hash: string; message_id: string }
      | undefined;
    if (!row) return;
    if (row.payload_hash !== key.payload)
      throw new GuestError(409, "IDEMPOTENCY_CONFLICT");
    const m = this.message(row.message_id);
    if (m.hidden) throw new GuestError(404, "NOT_FOUND");
    return this.dto(m);
  }
  submit(
    data: Submission,
    source: string,
    threadId?: string,
    owner = false,
    checkContext?: () => void,
  ): GuestMessage {
    this.cleanup(this.now());
    return this.db
      .transaction(() => {
        const now = this.now();
        const prior = this.retry(data, threadId);
        if (prior) return prior;
        this.capacity();
        if (!owner) this.guard(source);
        checkContext?.();
        if (
          (
            this.db.prepare("SELECT COUNT(*) n FROM messages").get() as {
              n: number;
            }
          ).n >= (this.options.maxMessages ?? 100000)
        )
          throw new GuestError(503, "STORAGE_LIMIT");
        if (threadId) {
          this.thread(threadId);
          if (
            !data.replyTo ||
            this.message(data.replyTo).thread_id !== threadId
          )
            bad("INVALID_REPLY");
        } else if (data.replyTo) bad("INVALID_REPLY");
        const duplicate = this.db
          .prepare(
            "SELECT m.id FROM messages m JOIN threads t ON t.id=m.thread_id WHERE m.source_hash=? AND m.body=? AND m.created_at>? AND ((? IS NOT NULL AND m.thread_id=?) OR (? IS NULL AND t.article_key IS ?)) LIMIT 1",
          )
          .get(
            source,
            data.body,
            now - 60000,
            threadId || null,
            threadId || null,
            threadId || null,
            data.articleKey || null,
          );
        if (duplicate && !owner) throw new GuestError(409, "DUPLICATE");
        const tid = threadId || randomUUID(),
          mid = randomUUID();
        if (!threadId)
          this.db
            .prepare(
              "INSERT INTO threads(id,article_key,created_at) VALUES(?,?,?)",
            )
            .run(tid, data.articleKey || null, now);
        this.db
          .prepare(
            "INSERT INTO messages(id,thread_id,reply_to,nickname,body,created_at,owner,source_hash) VALUES(?,?,?,?,?,?,?,?)",
          )
          .run(
            mid,
            tid,
            data.replyTo || null,
            data.nickname,
            data.body,
            now,
            owner ? 1 : 0,
            owner ? null : source,
          );
        const key = this.key(data, threadId);
        this.db
          .prepare("INSERT INTO keys VALUES(?,?,?,?)")
          .run(key.key, key.payload, mid, now);
        if (!owner) {
          this.db
            .prepare("INSERT INTO events VALUES(?,?,?)")
            .run(source, "write", now);
          this.db
            .prepare("INSERT INTO events VALUES(?,?,?)")
            .run("*", "write", now);
        } else
          this.db
            .prepare("INSERT INTO audit VALUES(?,?,?)")
            .run("reply", mid, now);
        return this.dto(this.message(mid));
      })
      .immediate();
  }
  private cursor(
    cursor: string | undefined,
    scope: string,
  ): [number, string] | null {
    if (!cursor) return null;
    try {
      if (cursor.length > 1024) bad();
      const v = JSON.parse(Buffer.from(cursor, "base64url").toString());
      if (
        v.scope !== scope ||
        !Number.isSafeInteger(v.time) ||
        typeof v.id !== "string" ||
        !/^[a-f0-9-]{36}$/.test(v.id)
      )
        bad();
      return [v.time, v.id];
    } catch {
      bad("INVALID_CURSOR");
    }
  }
  private page<T>(
    rows: Row[],
    limit: number,
    scope: string,
    map: (r: Row) => T,
  ): GuestPage<T> {
    const more = rows.length > limit,
      items = rows.slice(0, limit);
    const last = items.at(-1);
    return {
      items: items.map(map),
      ...(more && last
        ? {
            nextCursor: Buffer.from(
              JSON.stringify({ scope, time: last.created_at, id: last.id }),
            ).toString("base64url"),
          }
        : {}),
    };
  }
  list(
    article?: string,
    limit = 20,
    cursor?: string,
    admin = false,
  ): GuestPage<GuestThread> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 50)
      bad("INVALID_PAGE");
    const scope = JSON.stringify(["threads", article ?? null, admin]),
      at = this.cursor(cursor, scope);
    const rows = this.db
      .prepare(
        "SELECT * FROM threads WHERE (?=1 OR hidden=0) AND (? IS NULL OR article_key=?) AND (? IS NULL OR (created_at,id)<(?,?)) ORDER BY created_at DESC,id DESC LIMIT ?",
      )
      .all(
        admin ? 1 : 0,
        article ?? null,
        article ?? null,
        at?.[0] ?? null,
        at?.[0] ?? null,
        at?.[1] ?? null,
        limit + 1,
      ) as Row[];
    return this.page(rows, limit, scope, (r) => this.discussion(r.id, admin));
  }
  discussion(threadId: string, admin = false): GuestThread {
    const r = this.thread(threadId, admin);
    const root = this.db
      .prepare(
        "SELECT * FROM messages WHERE thread_id=? AND reply_to IS NULL LIMIT 1",
      )
      .get(r.id) as Row;
    const replies = this.db
      .prepare(
        "SELECT * FROM messages WHERE thread_id=? AND reply_to IS NOT NULL ORDER BY created_at,id LIMIT 3",
      )
      .all(r.id) as Row[];
    return {
      id: r.id,
      articleKey: r.article_key,
      source: null,
      root: this.dto(root),
      replies: replies.map((m) => this.dto(m)),
      replyCount: (
        this.db
          .prepare(
            "SELECT COUNT(*) n FROM messages WHERE thread_id=? AND reply_to IS NOT NULL",
          )
          .get(r.id) as { n: number }
      ).n,
      ...(admin ? { hidden: Boolean(r.hidden) } : {}),
    };
  }
  replies(
    threadId: string,
    limit = 20,
    cursor?: string,
    around?: string,
    admin = false,
  ): GuestPage<GuestMessage> {
    this.thread(threadId, admin);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) bad();
    const scope = "replies:" + threadId + ":" + admin;
    let at = this.cursor(cursor, scope);
    if (around) {
      if (cursor) bad();
      const m = this.message(around);
      if (m.thread_id !== threadId) bad("INVALID_REPLY");
      at = [m.created_at, m.id];
      const rows = this.db
        .prepare(
          "SELECT * FROM messages WHERE thread_id=? AND reply_to IS NOT NULL AND (created_at,id)>=(?,?) ORDER BY created_at,id LIMIT ?",
        )
        .all(threadId, m.created_at, m.id, limit + 1) as Row[];
      return this.page(rows, limit, scope, (r) => this.dto(r));
    }
    const rows = this.db
      .prepare(
        "SELECT * FROM messages WHERE thread_id=? AND reply_to IS NOT NULL AND (? IS NULL OR (created_at,id)>(?,?)) ORDER BY created_at,id LIMIT ?",
      )
      .all(
        threadId,
        at?.[0] ?? null,
        at?.[0] ?? null,
        at?.[1] ?? null,
        limit + 1,
      ) as Row[];
    return this.page(rows, limit, scope, (r) => this.dto(r));
  }
  report(messageId: string, source: string) {
    this.cleanup(this.now());
    this.db
      .transaction(() => {
        const now = this.now();
        this.guard(source, "report");
        const m = this.message(messageId);
        if (m.hidden || m.deleted) throw new GuestError(404, "NOT_FOUND");
        this.rate(source, "report", 5, now - 3600000);
        if (
          (
            this.db.prepare("SELECT COUNT(*) n FROM reports").get() as {
              n: number;
            }
          ).n >= 5000
        )
          throw new GuestError(503, "STORAGE_LIMIT");
        const result = this.db
          .prepare("INSERT OR IGNORE INTO reports VALUES(?,?,?)")
          .run(messageId, source, now);
        if (result.changes)
          this.db
            .prepare("INSERT INTO events VALUES(?,?,?)")
            .run(source, "report", now);
      })
      .immediate();
  }
  reports() {
    return this.db
      .prepare(
        "SELECT r.message_id AS messageId,r.created_at AS createdAt,m.thread_id AS threadId FROM reports r JOIN messages m ON m.id=r.message_id ORDER BY r.created_at DESC LIMIT 100",
      )
      .all();
  }
  moderate(value: Record<string, unknown>) {
    this.cleanup(this.now());
    this.db
      .transaction(() => {
        const { action, id } = value;
        if (action === "delete") {
          const m = this.message(String(id));
          this.db
            .prepare(
              "UPDATE messages SET deleted=1,body='',nickname='' WHERE id=?",
            )
            .run(m.id);
        } else if (action === "hide") {
          this.thread(String(id), true);
          if (typeof value.hidden !== "boolean") bad();
          this.db
            .prepare("UPDATE threads SET hidden=? WHERE id=?")
            .run(value.hidden ? 1 : 0, id);
        } else if (action === "enabled") {
          if (typeof value.enabled !== "boolean") bad();
          this.db
            .prepare("UPDATE settings SET enabled=? WHERE id=1")
            .run(value.enabled ? 1 : 0);
        } else if (action === "block") {
          const m = this.message(String(id));
          if (!m.source_hash) bad("SOURCE_EXPIRED");
          this.db
            .prepare("INSERT OR REPLACE INTO blocks VALUES(?,?)")
            .run(m.source_hash, this.now() + 7 * day);
        } else bad();
        this.db
          .prepare("INSERT INTO audit VALUES(?,?,?)")
          .run(action, String(id || ""), this.now());
      })
      .immediate();
  }
  async backup(destination: string) {
    this.capacity();
    if (fs.existsSync(destination))
      throw new Error("Backup destination exists");
    await this.db.backup(destination);
    fs.chmodSync(destination, 0o600);
  }
  checkpoint() {
    this.cleanup(this.now());
    this.db.pragma("wal_checkpoint(TRUNCATE)");
  }
  static restore(source: string, target: string) {
    const file = path.join(target, "guestbook.sqlite");
    if (
      fs.existsSync(target) &&
      (fs.lstatSync(target).isSymbolicLink() ||
        fs.readdirSync(target).length > 0)
    )
      throw new Error("Restore requires empty isolated directory");
    if (fs.existsSync(file)) throw new Error("Restore target exists");
    fs.mkdirSync(target, { recursive: true, mode: 0o700 });
    const original = new Database(source, {
      readonly: true,
      fileMustExist: true,
    });
    try {
      if (
        original.pragma("integrity_check", { simple: true }) !== "ok" ||
        (original.pragma("foreign_key_check") as unknown[]).length
      )
        throw new Error("Invalid backup");
    } finally {
      original.close();
    }
    fs.copyFileSync(source, file, fs.constants.COPYFILE_EXCL);
    fs.chmodSync(file, 0o600);
  }
}
