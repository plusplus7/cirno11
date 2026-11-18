export async function guestRequest<T>(
  route: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch('/api/guestbook' + route, {
    method: body === undefined ? 'GET' : 'POST',
    cache: 'no-store',
    credentials: 'omit',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: signal || AbortSignal.timeout(10000),
  });
  const result = await response.json().catch((error: unknown) => {
    if (error instanceof SyntaxError) return null;
    throw error;
  });
  if (!response.ok || !result?.ok) {
    const code = result?.error?.code;
    throw new Error(
      code === 'RATE_LIMITED'
        ? '提交太频繁，请稍后重试。'
        : code === 'VERIFICATION_FAILED'
          ? '验证未通过，请重新验证后提交。'
          : code === 'DUPLICATE'
            ? '这条留言刚刚已经提交过了。'
            : code === 'SOURCE_UNAVAILABLE'
              ? '原文章暂不可用，无法继续留言。'
              : code === 'SUBMISSIONS_CLOSED'
                ? '留言提交暂时关闭，已有讨论仍可阅读。'
                : '留言服务暂不可用，请稍后重试。',
    );
  }
  return result.data as T;
}
