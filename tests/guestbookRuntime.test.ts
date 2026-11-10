import { expect, it } from "vitest";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
it("boots real isolated loopback service, does not expose admin routes, and refuses missing private keys", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gb-runtime-"));
  const privateFile = path.join(root, 'config.json');
  fs.writeFileSync(privateFile, JSON.stringify({
    GUESTBOOK_PORT: "0",
    GUESTBOOK_DATA_ROOT: root,
    GUESTBOOK_PUBLIC_ORIGIN: "https://plusplus7.com",
    TURNSTILE_HOSTNAME: "plusplus7.com",
    GUESTBOOK_SERVICE_KEY: "s".repeat(40),
    GUESTBOOK_IP_KEY: "i".repeat(40),
  }), { mode: 0o600 });
  const env = { PATH: process.env.PATH, NODE_ENV: 'production', GUESTBOOK_CONFIG_FILE: privateFile };
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "src/guestbook/index.ts"],
    { env, stdio: ["ignore", "pipe", "pipe"] },
  );
  let output = "";
  try {
    const port = await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("startup timeout " + output)),
        5000,
      );
      child.stdout.on("data", (b) => {
        output += b;
        const m = output.match(/127\.0\.0\.1:(\d+)/);
        if (m) {
          clearTimeout(timer);
          resolve(Number(m[1]));
        }
      });
      child.once("exit", () => {
        clearTimeout(timer);
        reject(new Error("startup failed"));
      });
    });
    const base = `http://127.0.0.1:${port}`;
    expect((await fetch(base + "/api/session")).status).toBe(404);
    expect((await fetch(base + "/internal/guestbook/threads")).status).toBe(
      401,
    );
    const config = await (await fetch(base + "/api/guestbook/config")).json();
    expect(config.data.enabled).toBe(false);
    expect(JSON.stringify(config)).not.toContain("inherited-owner-secret");
    expect(fs.statSync(path.join(root, "guestbook.sqlite")).mode & 0o777).toBe(
      0o600,
    );
  } finally {
    child.kill("SIGTERM");
    await new Promise((r) => child.once("exit", r));
    fs.rmSync(root, { recursive: true, force: true });
  }
  const invalid = spawn(
    process.execPath,
    ["--import", "tsx", "src/guestbook/index.ts"],
    { env: { PATH: process.env.PATH }, stdio: "ignore" },
  );
  expect(await new Promise((r) => invalid.once("exit", r))).toBe(1);
}, 15000);
it("runs backup rotation and isolated restore through the real CLI without replacing live data", async () => {
  const { GuestbookStore } = await import("../src/guestbook/store");
  const { validateMessage } = await import("../src/guestbook/validation");
  const { randomUUID } = await import("node:crypto");
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const run = promisify(execFile);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gb-backup-cli-"));
  const data = path.join(root, "data"),
    backups = path.join(root, "backups");
  const live = new GuestbookStore(data);
  try {
    live.submit(
      validateMessage({
        nickname: "reader",
        body: "preserved record",
        token: "proof",
        idempotencyKey: randomUUID(),
      }),
      "source",
    );
    for (let n = 0; n < 4; n++)
      await run(process.execPath, [
        "--import",
        "tsx",
        "scripts/guestbook-backup.ts",
        data,
        backups,
      ]);
    const snapshots = fs.readdirSync(backups).filter(name => /^guestbook-\d+\.sqlite$/.test(name));
    expect(snapshots).toHaveLength(3);
    const snapshot = path.join(backups, snapshots.sort().at(-1)!);
    const target = path.join(root, "restored");
    await run(process.execPath, [
      "--import",
      "tsx",
      "scripts/guestbook-restore.ts",
      snapshot,
      target,
    ]);
    const restored = new GuestbookStore(target);
    try {
      expect(restored.list().items[0].root.body).toBe("preserved record");
    } finally {
      restored.close();
    }
    await expect(
      run(process.execPath, [
        "--import",
        "tsx",
        "scripts/guestbook-restore.ts",
        snapshot,
        data,
      ]),
    ).rejects.toThrow();
    expect(live.list().items[0].root.body).toBe("preserved record");
  } finally {
    live.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}, 15000);
