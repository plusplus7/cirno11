export class TurnstileVerifier {
  private active = 0;
  constructor(
    private secret: string,
    private hostname: string,
    private fetcher: typeof fetch = fetch,
    private timeout = 5000,
  ) {}
  async verify(token: string): Promise<boolean> {
    if (
      !this.secret ||
      !this.hostname ||
      !token ||
      token.length > 2048 ||
      this.active >= 4
    )
      return false;
    this.active++;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);
    try {
      const response = await this.fetcher(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
          method: "POST",
          redirect: "error",
          signal: controller.signal,
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ secret: this.secret, response: token }),
        },
      );
      if (!response.ok) {
        await response.body?.cancel();
        return false;
      }
      const reader = response.body?.getReader();
      if (!reader) return false;
      let size = 0,
        raw = "";
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 16384) {
          await reader.cancel();
          return false;
        }
        raw += decoder.decode(value, { stream: true });
      }
      const r = JSON.parse(raw + decoder.decode());
      return (
        r.success === true &&
        r.hostname === this.hostname &&
        r.action === "guestbook-submit"
      );
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
      this.active--;
    }
  }
}
