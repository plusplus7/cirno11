import { afterEach, expect, it, vi } from 'vitest';
import { guestRequest } from '../src/client/guestbook/api';

afterEach(() => vi.unstubAllGlobals());

it.each([
  [404, 'Not Found'],
  [502, '<html>Bad Gateway</html>'],
])('shows the guestbook recovery message for a non-JSON %i', async (status, body) => {
  vi.stubGlobal('fetch', async () => new Response(body, { status }));
  await expect(guestRequest('/threads')).rejects.toThrow('留言服务暂不可用，请稍后重试。');
});

it('keeps the specific message for a valid guestbook error response', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json({ ok: false, error: { code: 'RATE_LIMITED' } }, { status: 429 }),
  );
  await expect(guestRequest('/threads')).rejects.toThrow('提交太频繁，请稍后重试。');
});
