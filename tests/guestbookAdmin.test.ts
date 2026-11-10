import express from "express";
import { expect, it } from "vitest";
import type { Server } from "node:http";
import { createAdminRouter } from "../src/server/routes/adminRoutes";
import { createSessionToken, csrfTokenFor } from "../src/server/auth/session";
import type { AppConfig } from "../src/server/config/env";
it("gates the private bridge by owner session, origin and CSRF without forwarding cookies", async () => {
  let forwarded = false;
  const upstream = express();
  upstream.use(express.json());
  upstream.post("/internal/guestbook/manage", (req, res) => {
    expect(req.header("cookie")).toBeUndefined();
    expect(req.header("authorization")).toBe("Bearer " + "s".repeat(40));
    forwarded = true;
    res.json({ ok: true, data: { updated: true } });
  });
  const target = await listen(upstream);
  const config = {
    adminPassword: "password",
    sessionSecret: "session-key",
    publicBaseUrl: "http://localhost:3000",
    guestbookPort: (target.address() as { port: number }).port,
    guestbookServiceKey: "s".repeat(40),
  } as AppConfig;
  const app = express();
  app.use(express.json());
  app.use(
    "/api",
    createAdminRouter(config, {} as never, {} as never, {} as never),
  );
  const server = await listen(app);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/guestbook-admin/manage`;
  try {
    const token = createSessionToken(config),
      cookie = `cirno11_session=${token}`;
    const post = (headers: Record<string, string>) =>
      fetch(base, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify({ action: "enabled", enabled: false }),
      });
    for (const headers of [
      {},
      { cookie: `cirno11_session=${createSessionToken(config, 0)}` },
      { cookie },
      {
        cookie,
        "x-csrf-token": csrfTokenFor(token, config),
        origin: "https://evil.example",
      },
    ] as Record<string, string>[]) {
      const r = await post(headers);
      expect([401, 403]).toContain(r.status);
      expect(r.headers.get("cache-control")).toContain("no-store");
    }
    expect(forwarded).toBe(false);
    const r = await post({
      cookie,
      "x-csrf-token": csrfTokenFor(token, config),
      origin: config.publicBaseUrl,
    });
    expect(r.status).toBe(200);
    expect(forwarded).toBe(true);
  } finally {
    await Promise.all([
      new Promise<void>((r) => server.close(() => r())),
      new Promise<void>((r) => target.close(() => r())),
    ]);
  }
});
function listen(app: express.Express): Promise<Server> {
  return new Promise((r) => {
    const s = app.listen(0, "127.0.0.1", () => r(s));
  });
}
it("bounds private reply pagination instead of leaving deep replies unmanageable", async () => {
  const { proxyGuestbook } = await import(
    "../src/server/routes/guestbookProxy"
  );
  let checked = false;
  const upstream = express();
  upstream.get("/internal/guestbook/replies", (req, res) => {
    checked = true;
    expect(req.query.threadId).toBe("12345678-1234-1234-8234-123456789abc");
    res.json({ ok: true, data: { items: [] } });
  });
  const target = await listen(upstream);
  const app = express();
  app.get(
    "/replies",
    (req, res) =>
      void proxyGuestbook(
        {
          guestbookPort: (target.address() as { port: number }).port,
          guestbookServiceKey: "s".repeat(40),
        } as AppConfig,
        "replies",
        req,
        res,
      ),
  );
  const server = await listen(app);
  try {
    const r = await fetch(
      `http://127.0.0.1:${(server.address() as { port: number }).port}/replies?threadId=12345678-1234-1234-8234-123456789abc`,
    );
    expect(r.status).toBe(200);
    expect(checked).toBe(true);
  } finally {
    await Promise.all([
      new Promise<void>((r) => server.close(() => r())),
      new Promise<void>((r) => target.close(() => r())),
    ]);
  }
});
