import { createHash } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { computeStats } from '../../../public/lab/caeloris/stats.js';
import Database from 'better-sqlite3';
import express from 'express';
import multer from 'multer';
import { asyncHandler, fail, ok } from './http';
import { ContentValidationError } from '../../shared/validation';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 16 * 1024 * 1024,
    fieldSize: 32 * 1024 * 1024,
    files: 1,
    fields: 1,
    parts: 3,
  },
}).single('file');

function invalid(message: string): never {
  throw new ContentValidationError([{ path: 'routes', message }], 'Caeloris');
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('记录格式无效');
  return value as Record<string, unknown>;
}

function string(value: unknown, limit: number) {
  if (typeof value !== 'string' || value.length > limit) invalid('文字字段无效');
  return value;
}

function point(value: unknown) {
  if (!Array.isArray(value) || value.length !== 4) invalid('采样点无效');
  const [lon, lat, elevation, time] = value;
  if (
    !Number.isFinite(lon) ||
    Math.abs(lon) > 180 ||
    !Number.isFinite(lat) ||
    Math.abs(lat) > 90 ||
    !(elevation === null || Number.isFinite(elevation)) ||
    !(time === null || (Number.isFinite(time) && Math.abs(time) <= 8640000000000000))
  )
    invalid('采样点超出范围');
  return [lon, lat, elevation, time];
}

function normalize(input: unknown, hash: string, format: string) {
  if (!Array.isArray(input) || !input.length || input.length > 2048) invalid('轨迹数量无效');
  let samples = 0,
    waypoints = 0;
  return input.map((item: unknown, index) => {
    const row = object(item);
    const name = string(row.name, 512).trim();
    const date = string(row.date, 10);
    if (
      !name ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      typeof row.recorded !== 'boolean'
    )
      invalid('路线名称、日期或状态无效');
    if (!Array.isArray(row.segments) || !row.segments.length) invalid('缺少采样点');
    const segments = row.segments.map((line: unknown) => {
      if (!Array.isArray(line) || !line.length || (samples += line.length) > 250000)
        invalid('采样点数量无效');
      return line.map(point);
    });
    if (!Array.isArray(row.waypoints) || (waypoints += row.waypoints.length) > 10000)
      invalid('航点数量无效');
    if (!Array.isArray(row.tags) || row.tags.length > 32) invalid('标签数量无效');
    if (!['WGS84', 'GCJ-02'].includes(String(row.sourceCrs))) invalid('请确认源坐标系');
    const rawSource = row.source == null ? {} : object(row.source);
    const source: Record<string, number> = {};
    for (const key of ['distance', 'climb', 'moving']) {
      const value = rawSource[key];
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) source[key] = value;
    }
    return {
      source,
      id: hash + '-' + index,
      name,
      date,
      recorded: row.recorded,
      format,
      tags: row.tags.map((t) => string(t, 128)),
      notes: string(row.notes, 30000),
      segments,
      waypoints: row.waypoints.map((item: unknown) => {
        const wp = object(item);
        return { name: string(wp.name, 512), point: point(wp.point) };
      }),
      coordinates: { status: 'confirmed', canonicalCrs: 'WGS84', sourceCrs: row.sourceCrs },
    };
  });
}

export function caelorisRoutes(mediaRoot: string) {
  const directory = () => path.resolve(mediaRoot, '..', 'caeloris-private');
  const databasePath = () => path.join(directory(), 'tracks.sqlite');
  function read(sql: string) {
    if (!existsSync(databasePath())) return [];
    const db = new Database(databasePath(), { readonly: true });
    try {
      return db.prepare(sql).all();
    } finally {
      db.close();
    }
  }
  const owner = express.Router();
  owner.get('/uploads', (_req, res) => {
    const uploads = read(`SELECT u.hash, u.filename, u.count,
      json_group_array(json_object('id', t.id, 'name', json_extract(t.summary, '$.name'),
        'tags', json_extract(t.summary, '$.tags'))
        ORDER BY t.rowid) FILTER (WHERE t.id IS NOT NULL) AS routes
      FROM uploads u LEFT JOIN tracks t ON t.upload = u.hash
      GROUP BY u.rowid ORDER BY u.rowid DESC`) as {
      hash: string; filename: string; count: number; routes: string;
    }[];
    ok(res, uploads.map(row => ({ ...row, routes: JSON.parse(row.routes) })));
  });
  owner.patch('/routes/:id', express.json(), (req, res) => {
    const name = string(object(req.body).name, 512).trim();
    if (!name) return fail(res, 400, 'INVALID_NAME', '路线名称不能为空');
    if (existsSync(databasePath())) {
      const db = new Database(databasePath(), { fileMustExist: true });
      try {
        const result = db.prepare(`UPDATE tracks SET summary = json_set(summary, '$.name', ?),
          detail = json_set(detail, '$.name', ?) WHERE id = ?`).run(name, name, req.params.id);
        if (result.changes) return ok(res, { name });
      } finally {
        db.close();
      }
    }
    fail(res, 404, 'TRACK_NOT_FOUND', '轨迹已撤下或不存在');
  });
  owner.post(
    '/uploads',
    (req, res, next) =>
      upload(req, res, (error) => {
        if (error instanceof multer.MulterError) {
          fail(
            res,
            error.code.startsWith('LIMIT_') ? 413 : 400,
            'INVALID_TRACK_UPLOAD',
            '轨迹上传格式或大小不符合限制',
          );
        } else next(error);
      }),
    asyncHandler(async (req, res) => {
      const original = req.file;
      if (!original?.size) invalid('请选择轨迹文件');
      let input: unknown;
      try {
        input = JSON.parse(req.body.routes);
      } catch {
        invalid('无法读取路线数据');
      }
      let filename: string;
      try {
        filename = path.basename(decodeURIComponent(original.originalname));
      } catch {
        invalid('文件名编码无效');
      }
      const format = path.extname(filename).slice(1).toUpperCase();
      if (!['GPX', 'KML', 'KMZ', 'FIT', 'TCX', 'GEOJSON', 'JSON'].includes(format))
        invalid('不支持的文件格式');
      const hash = createHash('sha256').update(original.buffer).digest('hex');
      const rows = normalize(input, hash, format);
      mkdirSync(directory(), { recursive: true, mode: 0o700 });
      const db = new Database(databasePath());
      try {
        db.pragma('foreign_keys=ON');
        db.exec(`CREATE TABLE IF NOT EXISTS uploads (hash TEXT PRIMARY KEY, filename TEXT NOT NULL, original BLOB NOT NULL, count INTEGER NOT NULL);
          CREATE TABLE IF NOT EXISTS tracks (id TEXT PRIMARY KEY, upload TEXT NOT NULL REFERENCES uploads(hash) ON DELETE CASCADE, summary TEXT NOT NULL, detail TEXT NOT NULL);`);
        const added = db.transaction(() => {
          if (
            !db
              .prepare('INSERT INTO uploads VALUES(?,?,?,?) ON CONFLICT(hash) DO NOTHING')
              .run(hash, filename, original.buffer, rows.length).changes
          )
            return 0;
          const insert = db.prepare('INSERT INTO tracks VALUES(?,?,?,?)');
          for (const row of rows) {
            const { segments, waypoints, notes, ...metadata } = row;
            const { distance, climb, moving } = computeStats(segments);
            const stride = Math.max(1, Math.ceil(segments.reduce((n, s) => n + s.length, 0) / 80));
            let index = 0;
            const outline = segments
              .map((line) => line.filter(() => index++ % stride === 0).map((p) => p.slice(0, 2)))
              .filter((line) => line.length);
            const summary = { ...metadata, stats: { distance, climb, moving }, segments: outline };
            insert.run(
              row.id,
              hash,
              JSON.stringify(summary),
              JSON.stringify({ ...metadata, segments, waypoints, notes }),
            );
          }
          return rows.length;
        })();
        ok(res, { added });
      } finally {
        db.close();
      }
    }),
  );
  owner.delete('/uploads/:hash', (req, res) => {
    if (!/^[a-f0-9]{64}$/.test(req.params.hash))
      return fail(res, 400, 'INVALID_ID', '文件标识无效');
    if (existsSync(databasePath())) {
      const db = new Database(databasePath());
      try {
        db.pragma('foreign_keys=ON');
        db.prepare('DELETE FROM uploads WHERE hash=?').run(req.params.hash);
      } finally {
        db.close();
      }
    }
    ok(res, { removed: true });
  });
  const list: express.RequestHandler = (_req, res) => {
    res.set('Cache-Control', 'no-store');
    ok(
      res,
      (read('SELECT summary FROM tracks') as { summary: string }[]).map((row) =>
        JSON.parse(row.summary),
      ),
    );
  };
  const detail: express.RequestHandler = (req, res) => {
    res.set('Cache-Control', 'no-store');
    const id = req.params.id;
    if (typeof id === 'string' && /^[a-f0-9]{64}-\d{1,4}$/.test(id) && existsSync(databasePath())) {
      const db = new Database(databasePath(), { readonly: true });
      try {
        const row = db.prepare('SELECT detail FROM tracks WHERE id=?').get(id) as
          | { detail: string }
          | undefined;
        if (row) return ok(res, JSON.parse(row.detail));
      } finally {
        db.close();
      }
    }
    fail(res, 404, 'TRACK_NOT_FOUND', '轨迹已撤下或不存在');
  };
  return { list, detail, owner };
}
