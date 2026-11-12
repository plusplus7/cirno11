// Runs in the browser, also serialized into the early document observer.
export function articleBodyReady(html, selector, cache = {}) {
  const body = document.querySelector(selector);
  if (!body) return false;
  const text = (root, omitCopies) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let result = '',
      node;
    while ((node = walker.nextNode()))
      if (!omitCopies || !node.parentElement?.closest('.code-copy-button'))
        result += node.textContent;
    return result;
  };
  const signature = (root, omitCopies) =>
    JSON.stringify({
      text: text(root, omitCopies),
      nodes: [...root.querySelectorAll('h1,h2,h3,h4,h5,h6,img,a,pre,code,table,tr,td,th')]
        .filter((node) => !omitCopies || !node.closest('.code-copy-button'))
        .map((node) => [
          node.tagName,
          node.id,
          node.getAttribute('src'),
          node.getAttribute('href'),
          node.tagName === 'IMG' ? '' : text(node, omitCopies),
        ]),
    });
  if (cache.html !== html) {
    // Template content is inert: inspecting expected markup must never fetch media.
    const template = document.createElement('template');
    template.innerHTML = html;
    cache.html = html;
    cache.signature = signature(template.content, false);
  }
  if (signature(body, true) !== cache.signature) return false;
  const visible = (el) => {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        style.visibility === 'collapse' ||
        Number(style.opacity) === 0 ||
        style.contentVisibility === 'hidden'
      )
        return false;
    }
    return true;
  };
  return (
    visible(body) &&
    [...body.querySelectorAll('p,h1,h2,h3,h4,h5,h6,pre,table,img')]
      .filter((el) => el.tagName === 'IMG' || el.textContent.trim())
      .every(visible)
  );
}

// Expected image nodes must participate in layout, including lazy images below the fold.
export function expectedImagesVisible(selectors) {
  return selectors.every(({ selector, count }) => {
    const images = [...document.querySelectorAll(selector)];
    return (
      images.length === count &&
      images.every((image) => {
        const rect = image.getBoundingClientRect();
        if (!rect.width || !rect.height) return false;
        for (let node = image; node; node = node.parentElement) {
          const style = getComputedStyle(node);
          if (
            style.display === 'none' ||
            style.visibility === 'hidden' ||
            Number(style.opacity) === 0 ||
            style.contentVisibility === 'hidden'
          )
            return false;
        }
        return true;
      })
    );
  });
}
