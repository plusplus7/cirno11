import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { GuestMessageView } from "../src/client/guestbook/Guestbook";
import { classifyPublicRoute, titleForPath } from "../src/client/publicRouting";
import type { SiteData } from "../src/shared/types";
it("renders nickname/body/reply targets as inert text and does not link user URLs", () => {
  const html = renderToStaticMarkup(
    createElement(GuestMessageView, {
      message: {
        id: "a",
        threadId: "t",
        nickname: "<svg onload=alert(1)>",
        body: "<img src=x onerror=alert(1)>\nhttps://evil.example\n😀",
        createdAt: 1,
        owner: false,
        deleted: false,
        replyTo: {
          id: "b",
          nickname: "<script>alert(1)</script>",
          deleted: false,
        },
      },
    }),
  );
  expect(html).toContain("&lt;img");
  expect(html).not.toContain("<img");
  expect(html).not.toContain("<script>");
  expect(html).not.toContain('href="https://evil');
  expect(html).toContain("😀");
});
it("exposes no old body or identity for a deleted message", () => {
  const html = renderToStaticMarkup(
    createElement(GuestMessageView, {
      message: {
        id: "a",
        threadId: "t",
        nickname: "stale name",
        body: "stale body",
        createdAt: 1,
        owner: true,
        deleted: true,
      },
    }),
  );
  expect(html).not.toContain("stale");
  expect(html).not.toContain("站主");
  expect(html).toContain("已删除");
});
it("classifies and titles the standalone board", () => {
  expect(
    classifyPublicRoute("/guestbook", {
      posts: [],
      labTools: [],
    } as unknown as SiteData),
  ).toBe("guestbook");
  expect(titleForPath("/guestbook", [])).toContain("留言板");
});
