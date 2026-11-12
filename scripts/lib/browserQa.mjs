// Keep functional public-network waits distinct from controlled performance gates.
export function qaSettings(defaultOrigin = 'http://localhost:4100') {
  return {
    origin: process.env.QA_BASE_URL || defaultOrigin,
    timeout: Number(process.env.QA_EXPECT_TIMEOUT_MS || 5000),
  };
}
export async function launchQaBrowser(chromium, timeout, options = {}) {
  const proxy = process.env.QA_PROXY_URL;
  if (proxy) {
    const url = new URL(proxy);
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname))
      throw new Error('QA fixture proxy must be loopback HTTP');
  }
  const browser = await chromium.launch({
    ...options,
    channel: process.env.QA_BROWSER_CHANNEL || options.channel || undefined,
    ...(proxy
      ? {
          proxy: { server: proxy, bypass: '<-loopback>' },
          args: [...(options.args || []), '--ignore-certificate-errors'],
        }
      : {}),
  });
  if (timeout !== undefined && process.env.QA_EXPECT_TIMEOUT_MS) {
    const createPage = browser.newPage.bind(browser);
    browser.newPage = async (options) => {
      const page = await createPage(options);
      page.setDefaultTimeout(timeout);
      return page;
    };
    for (const context of browser.contexts()) context.setDefaultTimeout(timeout);
  }
  return browser;
}
