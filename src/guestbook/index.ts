// Deliberately no dotenv/config: production secrets are read into config from a
// private file, never into the startup environment or child-process environment.
import { loadGuestbookConfig } from "./validation";
import { GuestbookStore } from "./store";
import { createGuestbookApp } from "./app";
process.umask(0o077);
try {
  const config = loadGuestbookConfig();
  // Production refuses inherited credentials; development also clears them.
  for (const name of Object.keys(process.env))
    if (/^(GITHUB_|ADMIN_|SESSION_)/.test(name)) delete process.env[name];
  const store = new GuestbookStore(config.dataRoot, {
    minFreeBytes: config.minFreeBytes,
  });
  const server = createGuestbookApp(config, store).listen(
    config.port,
    "127.0.0.1",
    () =>
      console.log(
        `Guestbook listening on 127.0.0.1:${(server.address() as { port: number }).port}`,
      ),
  );
  const timer = setInterval(() => {
    try {
      store.checkpoint();
    } catch {
      console.error("Guestbook maintenance unavailable");
    }
  }, 60000);
  timer.unref();
  function stop() {
    clearInterval(timer);
    server.close(() => {
      store.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  }
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
} catch {
  console.error(
    "Guestbook startup failed; check private configuration and storage",
  );
  process.exitCode = 1;
}
