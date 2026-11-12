/** URL-safe diagnostics and CDP body accounting shared by the loading harness. */
export function redactURL(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'data:') return 'data:[omitted]';
    return `${url.protocol}//${url.host}${url.pathname}`;
  } catch {
    return '[invalid URL]';
  }
}
export function applyResponse(row, response) {
  Object.assign(row, {
    status: response.status,
    protocol: response.protocol,
    // requestServedFromCache can precede responseReceived (memory cache).
    cache: Boolean(row.cache || response.fromDiskCache || response.fromPrefetchCache),
    contentLength: Number(
      response.headers['Content-Length'] || response.headers['content-length'] || 0,
    ),
    encoding: response.headers['Content-Encoding'] || response.headers['content-encoding'] || null,
  });
}
export function finalizeBody(row) {
  if (
    !row.cache &&
    row.finish &&
    row.decodedBodyBytes > 0 &&
    row.encodedBodyBytes === 0 &&
    row.contentLength > 0
  ) {
    return {
      ...row,
      encodedBodyBytes: row.contentLength,
      encodedBodySource: 'completed-response-content-length',
    };
  }
  return { ...row, encodedBodySource: 'cdp-data-received' };
}

/** Independent visual evidence; never trigger lazy requests to make this pass. */
export function assessHomeVisuals({
  covers,
  photos,
  expectedPhotoCount,
  expectedPreparedCoverCount = 0,
}) {
  const coverCountPass = covers.length >= expectedPreparedCoverCount;
  const coverAspectPass = covers.every((cover) => {
    const match = /^([\d.]+)\s*\/\s*([\d.]+)$/.exec(cover.cssAspectRatio);
    if (!match || !(cover.width > 0) || !(cover.height > 0)) return false;
    const ratio = Number(match[1]) / Number(match[2]);
    return Number.isFinite(ratio) && ratio > 0 && Math.abs(cover.height - cover.width / ratio) <= 2;
  });
  const photoCountPass = photos.length === expectedPhotoCount;
  const photoDecodePass = photos.every(
    (photo) => photo.complete && photo.decoded && photo.naturalWidth > 0 && photo.naturalHeight > 0,
  );
  return {
    coverCountPass,
    coverAspectPass,
    photoCountPass,
    photoDecodePass,
    pass: coverCountPass && coverAspectPass && photoCountPass && photoDecodePass,
  };
}

/** Both independently completed public data and the rendered raw pin IDs are required. */
export function assessMapReadiness({ expectedPointIds, renderedPointIds, response }) {
  const equalIds = (actual) =>
    Array.isArray(actual) &&
    actual.every((id) => typeof id === 'string') &&
    new Set(actual).size === actual.length &&
    actual.length === expectedPointIds.length &&
    actual.every((id) => expectedPointIds.includes(id));
  return Boolean(
    response?.complete &&
      response.ok &&
      response.status >= 200 &&
      response.status < 300 &&
      equalIds(response.pointIds) &&
      equalIds(renderedPointIds),
  );
}

/** HTTP/2 CDP encoded-data counters include frame bytes; preserve them separately. */
export function finalizePublicBody(row, timingEntries = []) {
  const raw = row.cdpEncodedDataBytes ?? row.encodedBodyBytes;
  const common = { ...row, cdpEncodedDataBytes: raw };
  if (row.cache || row.revalidated)
    return {
      ...common,
      encodedBodyBytes: 0,
      encodedBodySource: 'cache-no-body-transfer',
      bodyAccountingExact: true,
    };
  if (row.finish && row.contentLength > 0)
    return {
      ...common,
      encodedBodyBytes: row.contentLength,
      encodedBodySource: 'completed-response-content-length',
      bodyAccountingExact: true,
    };
  const matches = timingEntries.filter((entry) => entry.url === row.url && entry.bytes > 0);
  const timing =
    matches.length && matches.every((entry) => entry.bytes === matches[0].bytes)
      ? matches[0]
      : null;
  if (row.finish && timing)
    return {
      ...common,
      encodedBodyBytes: timing.bytes,
      resourceTimingEncodedBodyBytes: timing.bytes,
      encodedBodySource: 'browser-encoded-body-size',
      bodyAccountingExact: true,
    };
  if (!row.encoding)
    return {
      ...common,
      encodedBodyBytes: row.decodedBodyBytes,
      encodedBodySource: 'unencoded-body-data-length',
      bodyAccountingExact: true,
    };
  return {
    ...common,
    encodedBodyBytes: raw,
    encodedBodySource: 'cdp-encoded-data-upper-bound',
    bodyAccountingExact: false,
  };
}
