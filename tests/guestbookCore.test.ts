import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  validateMessage,
  loadGuestbookConfig,
} from "../src/guestbook/validation";
import { GuestbookStore } from "../src/guestbook/store";
import { ArticleDirectory } from "../src/guestbook/articles";
const roots: string[] = [];
const stores: GuestbookStore[] = [];
function root() {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), "guestbook-"));
  roots.push(r);
  return r;
}
function store(options = {}) {
  const s = new GuestbookStore(root(), options);
  stores.push(s);
  return s;
}
const input = (extra = {}) => ({
  nickname: "访客",
  body: "<img src=x onerror=alert(1)>\n'; DROP TABLE messages; -- 😀",
  idempotencyKey: randomUUID(),
  token: "token",
  ...extra,
});
afterEach(() => {
  for (const s of stores.splice(0)) s.close();
  for (const r of roots.splice(0))
    fs.rmSync(r, { recursive: true, force: true });
});
describe("guestbook input boundary", () => {
  it("preserves code as plain data, counts Unicode and rejects role/object/unknown fields", () => {
    expect(validateMessage(input()).body).toContain("DROP TABLE");
    expect(
      validateMessage(input({ body: "😀".repeat(1000) })).body,
    ).toHaveLength(2000);
    for (const extra of [
      { body: "😀".repeat(1001) },
      { nickname: { $ne: "" } },
      { role: "owner" },
      { body: "x\0y" },
      { articleKey: "../private" },
      { idempotencyKey: "guess" },
    ])
      expect(() => validateMessage(input(extra))).toThrow();
  });
  it("does not expose inherited credentials and disables writes without verification configuration", () => {
    const c = loadGuestbookConfig({
      GUESTBOOK_DATA_ROOT: root(),
      GUESTBOOK_SERVICE_KEY: "s".repeat(40),
      GUESTBOOK_IP_KEY: "i".repeat(40),
      GITHUB_TOKEN: "inherited-secret-value",
      ADMIN_PASSWORD: "inherited-secret-value",
    });
    expect(c.writesConfigured).toBe(false);
    expect(JSON.stringify(c)).not.toContain("inherited-secret-value");
  });
});
describe("real SQLite discussions", () => {
  it("persists inert strings and filters one shared thread by source with stable replies", () => {
    const s = store();
    const a = s.submit(
      validateMessage(input({ articleKey: "article-a" })),
      "ip-a",
    );
    const b = s.submit(validateMessage(input({ body: "ordinary" })), "ip-b");
    const reply = s.submit(
      validateMessage(input({ body: "reply", replyTo: a.id })),
      "ip-c",
      a.threadId,
    );
    expect(s.list("article-a").items.map((t) => t.id)).toEqual([a.threadId]);
    expect(s.list("article-b").items).toEqual([]);
    expect(s.list().items).toHaveLength(2);
    expect(s.replies(a.threadId).items[0].id).toBe(reply.id);
    expect(() =>
      s.submit(validateMessage(input({ replyTo: b.id })), "ip-d", a.threadId),
    ).toThrow();
    s.close();
    const reopened = new GuestbookStore(s.root);
    stores.push(reopened);
    expect(reopened.list("article-a").items[0].root.body).toContain(
      "DROP TABLE",
    );
  });
  it("commits one idempotent record, rejects changed payload and never resurrects deletion", () => {
    const s = store();
    const data = validateMessage(input());
    const a = s.submit(data, "ip");
    expect(s.submit(data, "ip").id).toBe(a.id);
    expect(() => s.submit({ ...data, body: "changed" }, "ip")).toThrow();
    s.moderate({ action: "delete", id: a.id });
    expect(s.submit(data, "ip").body).toBe("");
    expect(s.list().items[0].root.deleted).toBe(true);
    s.moderate({ action: "hide", id: a.threadId, hidden: true });
    expect(s.list().items).toEqual([]);
    expect(() => s.replies(a.threadId)).toThrow();
    expect(() => s.submit(data, "ip")).toThrow();
  });
  it("bounds successful writes persistently across reopen and closes all anonymous mutation types", () => {
    const s = store();
    s.submit(validateMessage(input()), "ip");
    s.submit(validateMessage(input({ body: "two" })), "ip");
    expect(() =>
      s.submit(validateMessage(input({ body: "three" })), "ip"),
    ).toThrow();
    s.moderate({ action: "enabled", enabled: false });
    expect(() => s.submit(validateMessage(input()), "other")).toThrow();
    expect(() => s.report("missing", "other")).toThrow();
  });
  it("enforces message budget and consistent backup/isolated restore", async () => {
    const s = store({ maxMessages: 1 });
    const a = s.submit(validateMessage(input()), "ip");
    expect(() =>
      s.submit(validateMessage(input({ body: "overflow" })), "ip2"),
    ).toThrow();
    const backup = path.join(root(), "snapshot.sqlite");
    await s.backup(backup);
    const target = root();
    GuestbookStore.restore(backup, target);
    const restored = new GuestbookStore(target);
    stores.push(restored);
    expect(restored.list().items[0].root.id).toBe(a.id);
    expect(() => GuestbookStore.restore(backup, target)).toThrow();
  });
  it("binds cursor to article and clamps reads without offset scanning", () => {
    const s = store();
    s.submit(validateMessage(input()), "a");
    s.submit(validateMessage(input({ body: "b" })), "b");
    const p = s.list(undefined, 1);
    expect(p.items).toHaveLength(1);
    expect(p.nextCursor).toBeTruthy();
    expect(s.list(undefined, 1, p.nextCursor).items).toHaveLength(1);
    expect(() => s.list("other", 1, p.nextCursor)).toThrow();
  });
});
describe("active publication directory", () => {
  it("drops previous title/link when current symlink points to invalid or withdrawn manifest", () => {
    const r = root();
    const a = path.join(r, "a");
    const b = path.join(r, "b");
    fs.mkdirSync(path.join(a, "data"), { recursive: true });
    fs.mkdirSync(b);
    fs.writeFileSync(
      path.join(a, "data/manifest.json"),
      JSON.stringify({
        version: 2,
        posts: [{ slug: "article-a", title: "old title" }],
      }),
    );
    const current = path.join(r, "current");
    fs.symlinkSync(a, current);
    const dir = new ArticleDirectory(current);
    expect(dir.snapshot()?.get("article-a")?.title).toBe("old title");
    fs.unlinkSync(current);
    fs.symlinkSync(b, current);
    expect(dir.snapshot()).toBe(null);
    fs.mkdirSync(path.join(b, "data"));
    fs.writeFileSync(
      path.join(b, "data/manifest.json"),
      JSON.stringify({ version: 2, posts: [] }),
    );
    expect(dir.snapshot()?.size).toBe(0);
  });
});
it("reads a single discussion and a reply page around a deep permalink without leaking hidden threads", () => {
  let clock = Date.now();
  const s = store({ now: () => clock });
  const rootMessage = s.submit(validateMessage(input()), "a");
  let last = rootMessage;
  for (let n = 0; n < 25; n++) {
    clock += 61000;
    last = s.submit(
      validateMessage(input({ body: "reply " + n, replyTo: rootMessage.id })),
      "source-" + n,
      rootMessage.threadId,
    );
  }
  expect(s.discussion(rootMessage.threadId).root.id).toBe(rootMessage.id);
  const around = s.replies(rootMessage.threadId, 20, undefined, last.id);
  expect(around.items.some((m) => m.id === last.id)).toBe(true);
  s.moderate({ action: "hide", id: rootMessage.threadId, hidden: true });
  expect(() => s.discussion(rootMessage.threadId)).toThrow();
});
it("does not let ordinary read rate metadata exhaust the content database", () => {
  let clock = Date.now();
  const s = store({ now: () => clock, maxBytes: 1024 * 1024 });
  for (let minute = 0; minute < 50; minute++) {
    for (let n = 0; n < 100; n++) s.consumeRequest("a".repeat(64), false);
    clock += 60001;
  }
  expect(s.list().items).toEqual([]);
  expect(() => s.submit(validateMessage(input()), "writer")).not.toThrow();
});
it("preserves a pre-migration snapshot and rejects lock/corruption safely", async () => {
  const Database = (await import("better-sqlite3")).default;
  const r = root(),
    filename = path.join(r, "guestbook.sqlite");
  const previous = new Database(filename);
  previous.exec(
    "CREATE TABLE previous(value TEXT); INSERT INTO previous VALUES('preserved')",
  );
  previous.close();
  const s = new GuestbookStore(r);
  stores.push(s);
  expect(fs.existsSync(path.join(r, "pre-v1.sqlite"))).toBe(true);
  const backup = new Database(path.join(r, "pre-v1.sqlite"), {
    readonly: true,
  });
  expect(backup.prepare("SELECT value FROM previous").get()).toEqual({
    value: "preserved",
  });
  backup.close();
  const lock = new Database(filename);
  lock.exec("BEGIN IMMEDIATE");
  try {
    expect(() => s.submit(validateMessage(input()), "locked")).toThrow();
    expect(s.list().items).toEqual([]);
  } finally {
    lock.exec("ROLLBACK");
    lock.close();
  }
  const broken = root();
  fs.writeFileSync(path.join(broken, "guestbook.sqlite"), "not a database");
  expect(() => new GuestbookStore(broken)).toThrow();
});
it("refuses backup and writes when the reviewed free-space reserve cannot be maintained", async () => {
  const s = store({ minFreeBytes: Number.MAX_SAFE_INTEGER });
  const dest = path.join(root(), "low-disk.sqlite");
  await expect(s.backup(dest)).rejects.toThrow();
  expect(fs.existsSync(dest)).toBe(false);
  expect(() => s.submit(validateMessage(input()), "ip")).toThrow();
});
it("retains successful-write limits across restart and expires private source correlation after24h", () => {
  let clock = Date.now();
  const s = store({ now: () => clock });
  const first = s.submit(validateMessage(input()), "persistent-source");
  s.submit(validateMessage(input({ body: "two" })), "persistent-source");
  s.close();
  const reopened = new GuestbookStore(s.root, { now: () => clock });
  stores.push(reopened);
  expect(() =>
    reopened.submit(
      validateMessage(input({ body: "three" })),
      "persistent-source",
    ),
  ).toThrow();
  clock += 86400001;
  reopened.checkpoint();
  expect(() => reopened.moderate({ action: "block", id: first.id })).toThrow();
  expect(() =>
    reopened.submit(
      validateMessage(input({ body: "after expiry" })),
      "persistent-source",
    ),
  ).not.toThrow();
});
