import path from "node:path";
import { readPrivateConfigFile } from "../shared/privateConfig";
export class GuestError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}
export function bad(code = "INVALID_INPUT"): never {
  throw new GuestError(400, code);
}
export function object(
  value: unknown,
  allowed: string[],
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return bad();
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some((k) => !allowed.includes(k))) return bad();
  return v;
}
export function text(value: unknown, max: number, min = 1): string {
  if (typeof value !== "string") return bad();
  const t = value.trim();
  if (
    [...t].length < min ||
    [...t].length > max ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ud800-\udfff]/u.test(
      t.replace(/[\u{10000}-\u{10ffff}]/gu, ""),
    )
  )
    return bad();
  return t;
}
export function id(value: unknown): string {
  const s = text(value, 80);
  if (!/^[a-f0-9-]{36}$/.test(s)) return bad();
  return s;
}
export function articleKey(value: unknown): string {
  const s = text(value, 200);
  if (/[\/\\\u0000]/.test(s) || s === "." || s === ".." || s.includes(".."))
    return bad();
  return s;
}
export interface Submission {
  nickname: string;
  body: string;
  idempotencyKey: string;
  token: string;
  articleKey?: string;
  replyTo?: string;
}
export function validateMessage(value: unknown, reply = false): Submission {
  const v = object(value, [
    "nickname",
    "body",
    "idempotencyKey",
    "token",
    ...(reply ? ["replyTo"] : ["articleKey", "replyTo"]),
  ]);
  const key = text(v.idempotencyKey, 128);
  if (
    !/^[A-Za-z0-9_-]{32,128}$/.test(key) &&
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
      key,
    )
  )
    return bad();
  return {
    nickname: text(v.nickname, 30),
    body: text(v.body, 1000),
    idempotencyKey: key,
    token: text(v.token, 2048, 0),
    ...(v.articleKey === undefined
      ? {}
      : { articleKey: articleKey(v.articleKey) }),
    ...(v.replyTo === undefined ? {} : { replyTo: id(v.replyTo) }),
  };
}
export interface GuestbookConfig {
  port: number;
  dataRoot: string;
  currentRelease: string;
  sitekey: string;
  secret: string;
  hostname: string;
  origin: string;
  serviceKey: string;
  ipKey: string;
  writesConfigured: boolean;
  minFreeBytes: number;
}
export function loadGuestbookConfig(
  env: NodeJS.ProcessEnv = process.env,
): GuestbookConfig {
  const production = env.NODE_ENV === 'production';
  if (production && Object.keys(env).some(name => env[name] && (/^(GITHUB_|ADMIN_|SESSION_)/.test(name) || ['GUESTBOOK_SERVICE_KEY', 'GUESTBOOK_IP_KEY', 'TURNSTILE_SECRET_KEY'].includes(name))))
    throw new Error('Production guestbook secrets must not be supplied through environment variables');
  if (env.GUESTBOOK_CONFIG_FILE) {
    const values: unknown = JSON.parse(readPrivateConfigFile(env.GUESTBOOK_CONFIG_FILE, 16384));
    const allowed = ['GUESTBOOK_PORT', 'GUESTBOOK_DATA_ROOT', 'GUESTBOOK_CURRENT_RELEASE', 'GUESTBOOK_PUBLIC_ORIGIN', 'TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY', 'TURNSTILE_HOSTNAME', 'GUESTBOOK_SERVICE_KEY', 'GUESTBOOK_IP_KEY'];
    if (!values || typeof values !== 'object' || Array.isArray(values) || Object.entries(values).some(([key, value]) => !allowed.includes(key) || typeof value !== 'string'))
      throw new Error('Invalid private guestbook configuration');
    // Never assign these values to process.env: startup environments can be
    // copied into crash metadata, and child processes must not inherit secrets.
    return parseGuestbookConfig({ ...env, ...values, NODE_ENV: env.NODE_ENV });
  }
  if (production) throw new Error('Production guestbook requires a private configuration file');
  return parseGuestbookConfig(env);
}

function parseGuestbookConfig(env: NodeJS.ProcessEnv): GuestbookConfig {
  const serviceKey = env.GUESTBOOK_SERVICE_KEY || "",
    ipKey = env.GUESTBOOK_IP_KEY || "";
  if (serviceKey.length < 32 || ipKey.length < 32 || serviceKey === ipKey)
    throw new Error(
      "Guestbook requires distinct private service and address keys",
    );
  const hostname = env.TURNSTILE_HOSTNAME || "",
    origin = env.GUESTBOOK_PUBLIC_ORIGIN || "http://localhost:3000";
  const url = new URL(origin);
  if (url.origin !== origin) throw new Error("Invalid guestbook origin");
  if (hostname && hostname !== url.hostname)
    throw new Error("Verification hostname must match public origin");
  if (
    env.NODE_ENV === "production" &&
    (url.protocol !== "https:" ||
      ["localhost", "127.0.0.1"].includes(url.hostname))
  )
    throw new Error("Invalid production origin");
  const port = Number(env.GUESTBOOK_PORT || 4001);
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new Error("Invalid port");
  const dataRoot = path.resolve(
    env.GUESTBOOK_DATA_ROOT || "./.guestbook-private",
  );
  const currentRelease = path.resolve(
    env.GUESTBOOK_CURRENT_RELEASE || "./current",
  );
  for (const forbidden of [
    currentRelease,
    path.resolve("dist"),
    path.resolve("public"),
    path.resolve("media"),
    path.resolve("releases"),
  ])
    if (dataRoot === forbidden || dataRoot.startsWith(forbidden + path.sep))
      throw new Error("Guestbook datastore must be private and persistent");
  const sitekey = env.TURNSTILE_SITE_KEY || "0x4AAAAAAF69HXGeC5sjtUal",
    secret = env.TURNSTILE_SECRET_KEY || "";
  return {
    port,
    dataRoot,
    currentRelease,
    sitekey,
    secret,
    hostname,
    origin,
    serviceKey,
    ipKey,
    writesConfigured: Boolean(secret && hostname && sitekey),
    minFreeBytes: 512 * 1024 * 1024,
  };
}
