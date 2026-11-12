// Serialized into the browser. Keep readiness work scoped to the measured article.
export function installArticleReadinessObserver({ checkerSource, html }) {
  window.__refactor = { readable: null, enhanced: null, activation: 0 };
  if (!html) return;
  const checker = (0, eval)('(' + checkerSource + ')');
  const cache = {};
  const selector = '[data-prerendered-article] .article-body,#root article.article .article-body';
  const body = () => document.querySelector(selector);
  const stylesheet = (node) =>
    node?.matches?.('style,link[rel~="stylesheet"]') || node?.parentElement?.closest('style');
  const containsStylesheet = (node) =>
    stylesheet(node) || node?.querySelector?.('style,link[rel~="stylesheet"]');
  const touches = (node, article) =>
    Boolean(
      node && article && (node === article || article.contains(node) || node.contains?.(article)),
    );
  const scan = () => {
    if (window.__refactor.readable === null && checker(html, selector, cache))
      window.__refactor.readable = performance.now();
    if (
      window.__refactor.enhanced === null &&
      !document.querySelector('[data-prerendered-article]') &&
      checker(html, '#root article.article .article-body', cache)
    )
      window.__refactor.enhanced = performance.now();
    if (window.__refactor.readable !== null && window.__refactor.enhanced !== null) {
      observer.disconnect();
      document.removeEventListener('load', loaded, true);
      document.removeEventListener('DOMContentLoaded', scan);
    }
  };
  const observer = new MutationObserver((records) => {
    const article = body();
    if (
      records.some(
        (record) =>
          touches(record.target, article) ||
          stylesheet(record.target) ||
          [...record.addedNodes, ...record.removedNodes].some(
            (node) => touches(node, article) || containsStylesheet(node),
          ),
      )
    )
      scan();
  });
  const loaded = (event) => {
    if (stylesheet(event.target) || touches(event.target, body())) scan();
  };
  observer.observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });
  document.addEventListener('load', loaded, true);
  document.addEventListener('DOMContentLoaded', scan);
  scan();
}
