import { describe, expect, it } from 'vitest';
import {
  applyResponse,
  finalizeBody,
  redactURL,
  assessHomeVisuals,
  assessMapReadiness,
  finalizePublicBody,
} from '../scripts/lib/loadingMetrics.mjs';
describe('controlled loading diagnostics', () => {
  it('removes signed queries, credentials, fragments and data payloads', () => {
    expect(
      redactURL('https://user:password@blob.example/a.jpg?sig=secret&token=other#private'),
    ).toBe('https://blob.example/a.jpg');
    expect(redactURL('data:image/png;base64,private')).toBe('data:[omitted]');
  });
  it('preserves the earlier memory-cache event and never invents its transfer bytes', () => {
    const row = { cache: true, finish: 123, encodedBodyBytes: 0, decodedBodyBytes: 1000 };
    applyResponse(row, {
      status: 200,
      protocol: 'http/1.1',
      headers: { 'Content-Length': '200' },
      fromDiskCache: false,
    });
    expect(finalizeBody(row)).toMatchObject({
      cache: true,
      encodedBodyBytes: 0,
      encodedBodySource: 'cdp-data-received',
    });
  });
  it('counts completed tiny gzip bodies using exact Content-Length when Chrome omits encoded data length', () => {
    const row = { cache: false, finish: 123, encodedBodyBytes: 0, decodedBodyBytes: 1000 };
    applyResponse(row, {
      status: 200,
      protocol: 'http/1.1',
      headers: { 'Content-Length': '200', 'Content-Encoding': 'gzip' },
    });
    expect(finalizeBody(row)).toMatchObject({
      encodedBodyBytes: 200,
      decodedBodyBytes: 1000,
      encoding: 'gzip',
      encodedBodySource: 'completed-response-content-length',
    });
  });
  it('retains actual encoded counters for partial responses and binary cross-origin bodies', () => {
    expect(
      finalizeBody({
        encodedBodyBytes: 0,
        decodedBodyBytes: 100,
        contentLength: 1000,
        cache: false,
      }).encodedBodyBytes,
    ).toBe(0);
    expect(
      finalizeBody({
        encodedBodyBytes: 21780071,
        decodedBodyBytes: 21780071,
        finish: 123,
        contentLength: 21780071,
        cache: false,
      }).encodedBodyBytes,
    ).toBe(21780071);
  });
});

describe('home visual evidence protects the transfer budget', () => {
  const photo = { complete: true, decoded: true, naturalWidth: 800, naturalHeight: 600 };
  it('rejects the observed explicit-height regression despite the correct CSS aspect ratio', () => {
    expect(
      assessHomeVisuals({
        covers: [{ width: 661.922, height: 5504, cssAspectRatio: '16 / 9' }],
        photos: [photo, photo, photo],
        expectedPhotoCount: 3,
      }).coverAspectPass,
    ).toBe(false);
  });
  it('accepts registered cover geometry with all configured photos decoded', () => {
    expect(
      assessHomeVisuals({
        covers: [{ width: 661.922, height: 372.331, cssAspectRatio: '16 / 9' }],
        photos: [photo, photo, photo],
        expectedPhotoCount: 3,
        expectedPreparedCoverCount: 1,
      }).pass,
    ).toBe(true);
  });
  it('rejects missing or still-lazy photos and missing prepared covers', () => {
    expect(
      assessHomeVisuals({ covers: [], photos: [photo, photo], expectedPhotoCount: 3 })
        .photoCountPass,
    ).toBe(false);
    expect(
      assessHomeVisuals({
        covers: [],
        photos: [{ ...photo, complete: false, decoded: false, naturalWidth: 0 }],
        expectedPhotoCount: 1,
      }).photoDecodePass,
    ).toBe(false);
    expect(
      assessHomeVisuals({
        covers: [],
        photos: [],
        expectedPhotoCount: 0,
        expectedPreparedCoverCount: 1,
      }).coverCountPass,
    ).toBe(false);
  });
});

describe('map readiness requires successful data plus exact public pin set', () => {
  it('rejects failed, incomplete, missing or duplicate IDs independently of app status', () => {
    const expectedPointIds = ['one', 'two'],
      response = { complete: true, ok: true, status: 200, pointIds: ['one', 'two'] };
    expect(
      assessMapReadiness({ expectedPointIds, renderedPointIds: ['two', 'one'], response }),
    ).toBe(true);
    expect(
      assessMapReadiness({ expectedPointIds, renderedPointIds: ['one', 'one'], response }),
    ).toBe(false);
    expect(
      assessMapReadiness({
        expectedPointIds,
        renderedPointIds: ['one', 'two'],
        response: { ...response, complete: false },
      }),
    ).toBe(false);
    expect(
      assessMapReadiness({
        expectedPointIds: [],
        renderedPointIds: [],
        response: { complete: true, ok: false, status: 500, pointIds: [] },
      }),
    ).toBe(false);
    expect(
      assessMapReadiness({
        expectedPointIds: [],
        renderedPointIds: [],
        response: { complete: true, ok: true, status: 200, pointIds: null },
      }),
    ).toBe(false);
  });
});

describe('public HTTP2 body payload accounting', () => {
  it('separates observed HTTP2 frame bytes from completed binary Content-Length', () => {
    const row = {
      url: 'https://example.test/interior.webp',
      encodedBodyBytes: 252649,
      decodedBodyBytes: 252370,
      contentLength: 252370,
      finish: 1,
      cache: false,
      encoding: null,
    };
    expect(finalizePublicBody(row)).toMatchObject({
      encodedBodyBytes: 252370,
      cdpEncodedDataBytes: 252649,
      bodyAccountingExact: true,
    });
  });
  it('uses positive encodedBodySize for compressed responses without Content-Length', () => {
    const row = {
      url: 'https://example.test/app.js',
      encodedBodyBytes: 1109,
      decodedBodyBytes: 5000,
      contentLength: 0,
      finish: 1,
      cache: false,
      encoding: 'gzip',
    };
    expect(finalizePublicBody(row, [{ url: row.url, bytes: 1100 }])).toMatchObject({
      encodedBodyBytes: 1100,
      cdpEncodedDataBytes: 1109,
      bodyAccountingExact: true,
    });
    expect(
      finalizePublicBody({ ...row, cache: true }, [{ url: row.url, bytes: 1100 }]).encodedBodyBytes,
    ).toBe(0);
  });
  it('marks incomplete compressed bodies as upper bounds rather than inventing payload bytes', () => {
    expect(
      finalizePublicBody({
        url: 'https://example.test/app.js',
        encodedBodyBytes: 1109,
        decodedBodyBytes: 5000,
        contentLength: 9000,
        encoding: 'gzip',
      }),
    ).toMatchObject({ encodedBodyBytes: 1109, bodyAccountingExact: false });
  });
});
