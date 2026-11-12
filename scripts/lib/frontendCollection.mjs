export function isFrontendDependency(row) {
  if (['Image', 'Media'].includes(row.type) || /^(image|audio|video)\//.test(row.mimeType || ''))
    return false;
  if (/\.(avif|webp|jpe?g|png|gif|svg|mp3|mp4|webm|ogg)(?:$|[?#])/i.test(row.url)) return false;
  return ['Document', 'Script', 'Stylesheet', 'Font', 'Fetch', 'XHR'].includes(row.type);
}
export function frontendCollection(rows) {
  const frontend = rows.filter(isFrontendDependency);
  return {
    active: frontend.some((row) => !row.finish && !row.failed),
    bytes: frontend.reduce((sum, row) => sum + (row.encodedBodyBytes || 0), 0),
    signature: JSON.stringify(
      frontend.map((row) => [
        row.id,
        row.finish || 0,
        row.failed || '',
        row.status || 0,
        row.encodedBodyBytes || 0,
      ]),
    ),
  };
}
