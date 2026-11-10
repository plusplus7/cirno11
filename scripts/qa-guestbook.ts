// Isolated browser/API/SQLite acceptance. CAPTCHA UI and Siteverify are simulated;
// this never proves live Turnstile acceptance and never writes production data.
import express from "express";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { chromium, expect } from "@playwright/test";
import { createGuestbookApp } from "../src/guestbook/app";
import { GuestbookStore } from "../src/guestbook/store";
import {
  loadGuestbookConfig,
  validateMessage,
} from "../src/guestbook/validation";
import { TurnstileVerifier } from "../src/guestbook/turnstile";
import { createAdminRouter } from "../src/server/routes/adminRoutes";
import type { AppConfig } from "../src/server/config/env";
import type { Server } from "node:http";
import { FileContentStore } from "../src/server/content/fileContentStore";
import { PublishService } from "../src/server/publish/publishService";
const root = await fs.mkdtemp(path.join(os.tmpdir(), "gb-browser-"));
const output = path.resolve("output/guestbook");
await fs.mkdir(output, { recursive: true });
const data = JSON.parse(await fs.readFile("dist/data/manifest.json", "utf8"));
const article = data.posts[0];
if (!article) throw new Error("Build needs one published article");
let clock = Date.now();
const store = new GuestbookStore(path.join(root, "private"), {
  now: () => clock,
});
const web = express();
const server = await listen(web),
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const config = loadGuestbookConfig({
  GUESTBOOK_DATA_ROOT: store.root,
  GUESTBOOK_CURRENT_RELEASE: path.resolve("dist"),
  GUESTBOOK_PUBLIC_ORIGIN: origin,
  TURNSTILE_HOSTNAME: "127.0.0.1",
  TURNSTILE_SECRET_KEY: "simulation-only",
  GUESTBOOK_SERVICE_KEY: "s".repeat(40),
  GUESTBOOK_IP_KEY: "i".repeat(40),
});
const simulation =
  process.env.GUESTBOOK_SIMULATION_URL || "http://127.0.0.1:4399/turnstile";
const verifier = new TurnstileVerifier(
  "simulation-only",
  "127.0.0.1",
  (_url, options) => fetch(simulation + "/turnstile/v0/siteverify", options),
);
const service = await listen(createGuestbookApp(config, store, { verifier }));
const apiOrigin = `http://127.0.0.1:${(service.address() as { port: number }).port}`;
web.use((req, res, next) => {
  if (!req.path.startsWith("/api/guestbook/")) return next();
  void (async () => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c);
    const response = await fetch(apiOrigin + req.url, {
      method: req.method,
      headers: {
        "content-type": "application/json",
        ...(req.header("origin") ? { origin: req.header("origin")! } : {}),
        "x-real-ip": "127.0.0.1",
      },
      ...(req.method === "GET" ? {} : { body: Buffer.concat(chunks) }),
    });
    res.status(response.status);
    res.set("cache-control", "private, no-store");
    res.type("json").send(await response.text());
  })().catch(() => res.status(503).json({ ok: false }));
});
const ownerConfig = {
  contentRoot: path.join(root, "content"),
  localMediaRoot: path.join(root, "media"),
  distRoot: path.join(root, "dist"),
  releasesRoot: path.join(root, "releases"),
  currentReleasePath: path.join(root, "current"),
  publicMediaBaseUrl: "/media",
  port: 0,
  githubBranch: "main",
  adminPassword: "browser-owner-password",
  sessionSecret: "browser-session-secret-32-characters-long",
  publicBaseUrl: origin,
  guestbookPort: (service.address() as { port: number }).port,
  guestbookServiceKey: config.serviceKey,
} as AppConfig;
web.use(express.json());
web.use(
  "/api",
  createAdminRouter(
    ownerConfig,
    new FileContentStore(ownerConfig.contentRoot),
    {} as never,
    new PublishService(ownerConfig),
  ),
);
web.use(express.static("dist"));
web.use((_req, res) => res.sendFile(path.resolve("dist/index.html")));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const page = await context.newPage();
const consoleErrors: string[] = [];
page.on("pageerror", (e) => consoleErrors.push(e.message));
let scripts = 0;
await context.route(
  "https://challenges.cloudflare.com/turnstile/v0/api.js*",
  (route) => {
    scripts++;
    return route.fulfill({
      contentType: "application/javascript",
      body: `(()=>{let n=0;const entries=new Map();window.turnstile={render:(node,opts)=>{const id='widget-'+(++n);entries.set(id,opts);queueMicrotask(()=>opts.callback('proof-'+crypto.randomUUID()));return id},reset:id=>{const o=entries.get(id);if(o)queueMicrotask(()=>o.callback(window.__verificationInvalid?'invalid':'proof-'+crypto.randomUUID()))},remove:id=>entries.delete(id)}})();`,
    });
  },
);
try {
  await page.goto(origin + "/guestbook", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "留言板", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("还没有留言，写下第一句话吧。")).toBeVisible();
  expect(scripts).toBe(0);
  await page.getByRole("link", { name: "文章", exact: true }).first().click();
  await expect(page).toHaveURL(/\/blog$/);
  await page.goBack({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "留言板", exact: true }),
  ).toBeVisible();
  await page.goForward({ waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/blog$/);
  await page.goBack({ waitUntil: "domcontentloaded" });
  const payload =
    '<img src="https://attacker.invalid/x" onerror="window.__xss=1">\n<script>window.__xss=2</script>\nhttps://evil.example\n😀';
  await page.getByLabel("昵称", { exact: true }).fill("路过的人");
  await page.getByLabel("留言", { exact: true }).fill(payload);
  await expect(
    page.getByRole("button", { name: "发表留言", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "发表留言", exact: true }).click();
  await expect(page.locator(".guest-text").first()).toHaveText(payload);
  expect(
    await page.evaluate(() =>
      Boolean((window as unknown as { __xss?: number }).__xss),
    ),
  ).toBe(false);
  expect(
    await page
      .locator(".guest-text img,.guest-text script,.guest-text a")
      .count(),
  ).toBe(0);
  await page.screenshot({
    path: path.join(output, "desktop.png"),
    fullPage: true,
  });
  clock += 61000;
  await page.goto(origin + "/blog/" + encodeURIComponent(article.slug), {
    waitUntil: "domcontentloaded",
  });
  await expect(
    page.getByRole("heading", { name: "文章留言", exact: true }),
  ).toBeVisible();
  for (const text of [
    "这里的讨论也会收录到全站留言板。",
    "留下一句话",
    "无需注册。支持文字、换行和表情，昵称仅作为署名。",
  ])
    await expect(page.getByText(text, { exact: true })).toHaveCount(0);
  const nicknameBox = await page
    .getByLabel("昵称", { exact: true })
    .boundingBox();
  const submitBox = await page
    .getByRole("button", { name: "发表留言", exact: true })
    .boundingBox();
  expect(nicknameBox!.x + nicknameBox!.width).toBeLessThanOrEqual(submitBox!.x);
  expect(
    Math.abs(
      nicknameBox!.y +
        nicknameBox!.height / 2 -
        submitBox!.y -
        submitBox!.height / 2,
    ),
  ).toBeLessThan(2);
  await page.screenshot({
    path: path.join(output, "compact-article.png"),
    fullPage: true,
  });
  await expect(page.locator(".guest-text")).toHaveCount(0);
  await page.getByLabel("昵称", { exact: true }).fill("读者");
  await page.getByLabel("留言", { exact: true }).fill("文章里的问候");
  await page.getByRole("button", { name: "发表留言", exact: true }).click();
  await expect(page.locator(".guest-text").first()).toHaveText("文章里的问候");
  clock += 61000;
  await page.goto(origin + "/guestbook", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("link", { name: `来自《${article.title}》` }),
  ).toBeVisible();
  await page.getByRole("button", { name: "回复", exact: true }).first().click();
  await page.getByLabel("昵称", { exact: true }).fill("回信的人");
  await page.getByLabel("留言", { exact: true }).fill("收到你的问候");
  await page.getByRole("button", { name: "发表留言", exact: true }).click();
  await expect(page.getByText("收到你的问候", { exact: true })).toBeVisible();
  await page.goto(origin + "/blog/" + encodeURIComponent(article.slug), {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByText("收到你的问候", { exact: true })).toBeVisible();
  clock += 61000;
  // A stale in-flight reply response must not restore deleted content after refresh.
  const articleThread = store.list(article.slug).items[0];
  for (let n = 0; n < 5; n++)
    store.submit(
      validateMessage({
        nickname: "站主",
        body: "分页回复 " + n,
        replyTo: articleThread.root.id,
        idempotencyKey: randomUUID(),
        token: "",
      }),
      "owner",
      articleThread.id,
      true,
    );
  await page.goto(origin + "/guestbook?thread=" + articleThread.id, {
    waitUntil: "domcontentloaded",
  });
  let releaseReply!: () => void;
  const replyGate = new Promise<void>((r) => (releaseReply = r));
  let captured!: () => void;
  const capturedReply = new Promise<void>((r) => (captured = r));
  const pattern = "**/api/guestbook/threads/" + articleThread.id + "/replies*";
  await page.route(pattern, async (route) => {
    const response = await route.fetch();
    captured();
    await replyGate;
    await route.fulfill({ response });
  });
  await page.getByRole("button", { name: /展开 .* 条回复/ }).click();
  await capturedReply;
  const deletedReply = store
    .replies(articleThread.id)
    .items.find((m) => m.body === "收到你的问候")!;
  store.moderate({ action: "delete", id: deletedReply.id });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("收到你的问候", { exact: true })).toHaveCount(0);
  releaseReply();
  await page.waitForTimeout(150);
  await expect(page.getByText("收到你的问候", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /展开 .* 条回复/ }),
  ).toBeEnabled();
  await page.unroute(pattern);
  await page.goto(origin + "/blog/" + encodeURIComponent(article.slug), {
    waitUntil: "domcontentloaded",
  });
  // A failed verification preserves text and allows a fresh token retry.
  await page.getByLabel("昵称", { exact: true }).fill("等待验证");
  await page.getByLabel("留言", { exact: true }).fill("失败后保留这段草稿");
  await page.evaluate(() => {
    (
      window as unknown as { __verificationInvalid: boolean }
    ).__verificationInvalid = true;
  });
  await page
    .getByRole("button", { name: "重新验证", exact: true })
    .isVisible()
    .catch(() => false);
  // Force a fresh invalid token through this surface's actual reset lifecycle.
  await page.evaluate(() => {
    window.turnstile?.reset("widget-1");
  });
  await page.getByRole("button", { name: "发表留言", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "验证未通过" }),
  ).toBeVisible();
  await expect(page.getByLabel("留言", { exact: true })).toHaveValue(
    "失败后保留这段草稿",
  );
  await page.evaluate(() => {
    (
      window as unknown as { __verificationInvalid: boolean }
    ).__verificationInvalid = false;
  });
  await page.getByRole("button", { name: "重新验证", exact: true }).click();
  await page.getByRole("button", { name: "发表留言", exact: true }).click();
  await expect(
    page.getByText("失败后保留这段草稿", { exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/guestbook", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "留言板", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(
    await page
      .locator(".site-header")
      .evaluate((e) => e.getBoundingClientRect().height),
  ).toBeLessThanOrEqual(65);
  await page.screenshot({
    path: path.join(output, "mobile.png"),
    fullPage: true,
  });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: path.join(output, "zoom.png"),
    fullPage: true,
  });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
  });
  await page.getByLabel("留言", { exact: true }).focus();
  await expect(page.getByLabel("留言", { exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("昵称", { exact: true })).toBeFocused();
  // Admin uses real session, CSRF proxy, private key and same SQLite records.
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(origin + "/plusplus7_admin_portal", {
    waitUntil: "domcontentloaded",
  });
  const login = await context.request.post(origin + "/api/login", {
    data: { password: "browser-owner-password" },
  });
  expect(login.ok()).toBe(true);
  await page.reload();
  await page.getByRole("tab", { name: "留言管理", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "留言管理", exact: true }),
  ).toBeVisible();
  expect(await page.locator(".guest-admin .guest-text img").count()).toBe(0);
  await page.screenshot({
    path: path.join(output, "admin.png"),
    fullPage: true,
  });
  const rootMessage = store.list().items[0].root;
  await page.goto(origin + "/guestbook?thread=" + rootMessage.threadId, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByText(rootMessage.body, { exact: true })).toBeVisible();
  const loginData = await login.json();
  const manage = await context.request.post(
    origin + "/api/guestbook-admin/manage",
    {
      headers: { "x-csrf-token": loginData.data.csrfToken, origin },
      data: { action: "hide", id: rootMessage.threadId, hidden: true },
    },
  );
  expect(manage.ok()).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText(rootMessage.body, { exact: true })).toHaveCount(
    0,
  );
  // Real HTTP fault injection against the Postman Siteverify stand-in.
  for (const token of ["bad-host", "invalid", "html-error", "timeout"]) {
    clock += 61000;
    const count = store.list().items.length;
    const before = Date.now();
    const response = await fetch(apiOrigin + "/api/guestbook/threads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        nickname: "验证测试",
        body: "不得公开 " + token,
        token,
        idempotencyKey: randomUUID(),
      }),
    });
    expect(response.status).toBe(403);
    expect(store.list().items.length).toBe(count);
    if (token === "timeout") expect(Date.now() - before).toBeLessThan(6500);
  }
  clock += 61000;
  const proof = "replay-" + randomUUID();
  const send = (token: string) =>
    fetch(apiOrigin + "/api/guestbook/threads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        nickname: "验证测试",
        body: randomUUID(),
        token,
        idempotencyKey: randomUUID(),
      }),
    });
  expect((await send(proof)).status).toBe(200);
  expect((await send(proof)).status).toBe(403);
  // No guestbook service leaves article body fully readable.
  await new Promise<void>((r) => service.close(() => r()));
  await page.goto(origin + "/blog/" + encodeURIComponent(article.slug), {
    waitUntil: "domcontentloaded",
  });
  await expect(page.locator(".article-body")).toBeVisible();
  await expect(
    page.getByRole("alert").filter({ hasText: "留言服务暂不可用" }),
  ).toBeVisible();
  expect(consoleErrors).toEqual([]);
  await fs.writeFile(
    path.join(output, "results.json"),
    JSON.stringify(
      {
        passed: true,
        siteverify: "Postman stand-in",
        captchaUI: "fixture",
        checks: [
          "global/article shared storage",
          "flat replies",
          "literal XSS",
          "draft retry",
          "keyboard",
          "mobile",
          "200% font scaling",
          "real owner bridge",
          "hidden content",
          "stale reply invalidation",
          "Postman wrong-host/replay/HTML/timeout",
          "service outage",
        ],
        screenshots: ["desktop.png", "mobile.png", "zoom.png", "admin.png"],
      },
      null,
      2,
    ),
  );
  console.log(
    "Guestbook browser acceptance passed (simulated verification; real API/SQLite).",
  );
} catch (e) {
  await page.screenshot({
    path: path.join(output, "failure.png"),
    fullPage: true,
  });
  console.log(
    await page.evaluate(() => ({
      url: location.pathname,
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
      overflow: [...document.querySelectorAll("*")]
        .filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
        .slice(0, 10)
        .map((e) => ({
          tag: e.tagName,
          cls: e.className,
          right: e.getBoundingClientRect().right,
        })),
    })),
  );
  throw e;
} finally {
  await browser.close();
  await new Promise<void>((r) => server.close(() => r()));
  if (service.listening)
    await new Promise<void>((r) => service.close(() => r()));
  store.close();
  await fs.rm(root, { recursive: true, force: true });
}
function listen(app: express.Express): Promise<Server> {
  return new Promise((r) => {
    const s = app.listen(0, "127.0.0.1", () => r(s));
  });
}
