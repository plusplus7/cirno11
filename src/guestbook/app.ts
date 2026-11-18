import express from "express";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { ArticleDirectory } from "./articles";
import { GuestbookStore } from "./store";
import { TurnstileVerifier } from "./turnstile";
import {
  GuestError,
  articleKey,
  bad,
  id,
  object,
  validateMessage,
  type GuestbookConfig,
} from "./validation";
import type { GuestPage, GuestThread } from "../shared/guestbook";
interface Options {
  verifier?: { verify(token: string): Promise<boolean> };
  minFreeBytes?: number;
}
export function createGuestbookApp(
  config: GuestbookConfig,
  store: GuestbookStore,
  options: Options = {},
) {
  const app = express();
  app.disable("x-powered-by");
  app.set("query parser", "simple");
  const articles = new ArticleDirectory(config.currentRelease),
    verifier =
      options.verifier || new TurnstileVerifier(config.secret, config.hostname);
  const key = (req: express.Request) => {
    const socket = req.socket.remoteAddress || "";
    const trusted =
      socket === "127.0.0.1" ||
      socket === "::1" ||
      socket === "::ffff:127.0.0.1";
    const raw =
      trusted && typeof req.headers["x-real-ip"] === "string"
        ? req.headers["x-real-ip"]
        : socket;
    const address = isIP(raw) ? raw : "unknown";
    return createHmac("sha256", config.ipKey).update(address).digest("hex");
  };
  app.use((_req, res, next) => {
    res.set({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    next();
  });
  app.use("/api/guestbook", (req, res, next) => {
    try {
      store.consumeRequest(key(req), req.method === "POST");
      const origin = req.header("origin");
      if (
        req.method === "POST" &&
        origin !== undefined &&
        origin !== config.origin
      )
        throw new GuestError(403, "ORIGIN_REJECTED");
      next();
    } catch (e) {
      next(e);
    }
  });
  // Authenticate private ingress before parsing its body. Never publish this namespace in nginx.
  app.use("/internal/guestbook", (req, res, next) => {
    const received = Buffer.from(req.header("authorization") || ""),
      expected = Buffer.from("Bearer " + config.serviceKey);
    if (
      received.length !== expected.length ||
      !timingSafeEqual(received, expected)
    ) {
      res.status(401).json({ ok: false, error: { code: "UNAUTHENTICATED" } });
      return;
    }
    next();
  });
  const parseJson = express.json({ limit: "16kb", inflate: false });
  const json: express.RequestHandler = (req, res, next) => {
    if (req.is("application/json") === false) {
      next(new GuestError(415, "UNSUPPORTED_ENCODING"));
      return;
    }
    parseJson(req, res, next);
  };
  const wrap =
    (fn: (req: express.Request, res: express.Response) => unknown) =>
    (req: express.Request, res: express.Response, next: express.NextFunction) =>
      Promise.resolve()
        .then(() => fn(req, res))
        .catch(next);
  const ok = (res: express.Response, data: unknown) =>
    res.json({ ok: true, data });
  const query = (req: express.Request) => {
    const v = object(req.query, ["article", "limit", "cursor", "around"]);
    if (v.article !== undefined && typeof v.article !== "string") bad();
    if (v.cursor !== undefined && typeof v.cursor !== "string") bad();
    const limit = v.limit === undefined ? 20 : Number(v.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50)
      bad("INVALID_PAGE");
    return {
      article: v.article === undefined ? undefined : articleKey(v.article),
      limit,
      cursor: v.cursor as string | undefined,
      around: v.around === undefined ? undefined : id(v.around),
    };
  };
  const enrich = (
    page: GuestPage<GuestThread>,
    snapshot: ReturnType<ArticleDirectory["snapshot"]>,
  ) => ({
    ...page,
    items: page.items.map((t) => ({
      ...t,
      source: t.articleKey ? snapshot?.get(t.articleKey) || null : null,
    })),
  });
  const context = (tid?: string, article?: string) => {
    const source = tid ? store.thread(tid).article_key : article;
    if (source) {
      const snapshot = articles.snapshot();
      if (!snapshot) throw new GuestError(503, "SOURCE_UNAVAILABLE");
      if (!snapshot.has(source))
        throw new GuestError(400, "SOURCE_UNAVAILABLE");
    }
  };
  app.get(
    "/api/guestbook/config",
    wrap((_req, res) =>
      ok(res, {
        sitekey: config.sitekey,
        enabled: config.writesConfigured && store.enabled(),
      }),
    ),
  );
  app.get(
    "/api/guestbook/threads",
    wrap((req, res) => {
      const q = query(req),
        snapshot = articles.snapshot();
      if (q.article && !snapshot)
        throw new GuestError(503, "SOURCE_UNAVAILABLE");
      ok(res, enrich(store.list(q.article, q.limit, q.cursor), snapshot));
    }),
  );
  app.get(
    "/api/guestbook/threads/:id",
    wrap((req, res) =>
      ok(
        res,
        enrich(
          { items: [store.discussion(id(req.params.id))] },
          articles.snapshot(),
        ),
      ),
    ),
  );
  app.get(
    "/api/guestbook/threads/:id/replies",
    wrap((req, res) => {
      const q = query(req);
      if (q.article) bad();
      ok(res, store.replies(id(req.params.id), q.limit, q.cursor, q.around));
    }),
  );
  const pending = new Map<string, Promise<unknown>>();
  const submit = wrap(async (req, res) => {
    const tid = req.params.id === undefined ? undefined : id(req.params.id),
      data = validateMessage(req.body, Boolean(tid));
    context(tid, data.articleKey);
    const prior = store.retry(data, tid);
    if (prior) {
      ok(res, prior);
      return;
    }
    if (!config.writesConfigured)
      throw new GuestError(503, "VERIFICATION_UNAVAILABLE");
    store.guard(key(req));
    const existing = pending.get(data.idempotencyKey);
    if (existing) {
      await existing;
      const retried = store.retry(data, tid);
      if (retried) {
        ok(res, retried);
        return;
      }
    }
    if (pending.size >= 4) throw new GuestError(503, "BUSY");
    const operation = (async () => {
      if (!(await verifier.verify(data.token)))
        throw new GuestError(403, "VERIFICATION_FAILED");
      return store.submit(data, key(req), tid, false, () =>
        context(tid, data.articleKey),
      );
    })();
    pending.set(data.idempotencyKey, operation);
    try {
      ok(res, await operation);
    } finally {
      if (pending.get(data.idempotencyKey) === operation)
        pending.delete(data.idempotencyKey);
    }
  });
  app.post("/api/guestbook/threads", json, submit);
  app.post("/api/guestbook/threads/:id/replies", json, submit);
  app.post(
    "/api/guestbook/reports",
    json,
    wrap((req, res) => {
      const v = object(req.body, ["messageId"]);
      store.report(id(v.messageId), key(req));
      ok(res, { received: true });
    }),
  );
  app.get(
    "/internal/guestbook/threads",
    wrap((req, res) => {
      const q = query(req);
      ok(res, {
        ...enrich(
          store.list(q.article, q.limit, q.cursor, true),
          articles.snapshot(),
        ),
        enabled: store.enabled(),
      });
    }),
  );
  app.get(
    "/internal/guestbook/replies",
    wrap((req, res) => {
      const v = object(req.query, ["threadId", "limit", "cursor"]);
      const limit = v.limit === undefined ? 20 : Number(v.limit);
      if (v.cursor !== undefined && typeof v.cursor !== "string") bad();
      ok(
        res,
        store.replies(
          id(v.threadId),
          limit,
          v.cursor as string | undefined,
          undefined,
          true,
        ),
      );
    }),
  );
  app.get(
    "/internal/guestbook/reports",
    wrap((_req, res) => ok(res, store.reports())),
  );
  app.post(
    "/internal/guestbook/manage",
    json,
    wrap((req, res) => {
      const v = object(req.body, ["action", "id", "enabled", "hidden"]);
      if (v.id !== undefined) id(v.id);
      store.moderate(v);
      ok(res, { updated: true });
    }),
  );
  app.post(
    "/internal/guestbook/reply",
    json,
    wrap((req, res) => {
      const v = object(req.body, [
        "threadId",
        "replyTo",
        "body",
        "idempotencyKey",
      ]);
      const tid = id(v.threadId);
      const data = validateMessage(
        {
          nickname: "加七",
          body: v.body,
          idempotencyKey: v.idempotencyKey,
          replyTo: v.replyTo,
          token: "",
        },
        true,
      );
      context(tid);
      ok(
        res,
        store.submit(data, "owner", tid, true, () => context(tid)),
      );
    }),
  );
  app.use((_req, res) =>
    res.status(404).json({ ok: false, error: { code: "NOT_FOUND" } }),
  );
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const e = err as { type?: string };
      const status =
        err instanceof GuestError
          ? err.status
          : e.type === "entity.too.large"
            ? 413
            : ["encoding.unsupported", "charset.unsupported"].includes(e.type ?? "")
              ? 415
              : e instanceof SyntaxError
                ? 400
                : 503;
      if (status === 429) res.set("Retry-After", "60");
      res
        .status(status)
        .json({
          ok: false,
          error: {
            code:
              err instanceof GuestError
                ? err.code
                : status === 413
                  ? "REQUEST_TOO_LARGE"
                  : status === 415
                    ? "UNSUPPORTED_ENCODING"
                    : status === 400
                      ? "INVALID_JSON"
                      : "UNAVAILABLE",
          },
        });
    },
  );
  return app;
}
