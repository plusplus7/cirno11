import type { Request, Response } from "express";
import type { AppConfig } from "../config/env";
// Route and upstream are fixed by code; neither accepts a user-selected URL.
export async function proxyGuestbook(
  config: AppConfig,
  route: "threads" | "reports" | "manage" | "reply" | "replies",
  req: Request,
  res: Response,
) {
  res.set("Cache-Control", "private, no-store");
  const port = config.guestbookPort || 4001;
  if (
    !config.guestbookServiceKey ||
    config.guestbookServiceKey.length < 32 ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    res
      .status(503)
      .json({
        ok: false,
        error: { code: "GUESTBOOK_UNAVAILABLE", message: "留言服务尚未配置。" },
      });
    return;
  }
  try {
    const query = new URLSearchParams();
    if (route === "threads" || route === "replies")
      for (const name of [
        "limit",
        "cursor",
        ...(route === "threads" ? ["article"] : ["threadId"]),
      ]) {
        const value = req.query[name];
        if (value !== undefined) {
          if (typeof value !== "string" || value.length > 1024)
            throw new Error("Invalid query");
          query.set(name, value);
        }
      }
    const body = req.method === "POST" ? JSON.stringify(req.body) : undefined;
    if (body && Buffer.byteLength(body) > 16384) {
      res
        .status(413)
        .json({
          ok: false,
          error: { code: "REQUEST_TOO_LARGE", message: "请求过大。" },
        });
      return;
    }
    const response = await fetch(
      `http://127.0.0.1:${port}/internal/guestbook/${route}${query.size ? "?" + query : ""}`,
      {
        method: req.method,
        redirect: "error",
        signal: AbortSignal.timeout(5000),
        headers: {
          authorization: "Bearer " + config.guestbookServiceKey,
          "content-type": "application/json",
        },
        body,
      },
    );
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Empty upstream");
    let bytes = 0,
      text = "";
    const decode = new TextDecoder();
    while (true) {
      const r = await reader.read();
      if (r.done) break;
      bytes += r.value.length;
      if (bytes > 1024 * 1024) {
        await reader.cancel();
        throw new Error("Large response");
      }
      text += decode.decode(r.value, { stream: true });
    }
    const result = JSON.parse(text + decode.decode());
    if (!result || typeof result.ok !== "boolean")
      throw new Error("Invalid upstream");
    if (!response.ok || !result.ok) {
      res
        .status(
          [400, 403, 404, 409, 429].includes(response.status)
            ? response.status
            : 503,
        )
        .json({
          ok: false,
          error: {
            code: "GUESTBOOK_REJECTED",
            message: "留言操作未完成，请检查状态后重试。",
          },
        });
      return;
    }
    res.json({ ok: true, data: result.data });
  } catch {
    res
      .status(503)
      .json({
        ok: false,
        error: { code: "GUESTBOOK_UNAVAILABLE", message: "留言服务暂不可用。" },
      });
  }
}
