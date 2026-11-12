import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  TrafficDiagnostics,
  TrafficMetrics,
  TrafficStatus,
} from '../shared/trafficDiagnostics';
import type { TrafficGeolocation, TrafficLocation } from '../shared/trafficGeolocation';
import { api, ApiError } from './api';
import './styles/traffic-diagnostics.css';

const number = new Intl.NumberFormat('zh-CN');
const percent = (requests: number, total: number) =>
  `${number.format(total ? Math.round((requests / total) * 1000) / 10 : 0)}%`;
const dateTime = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai',
        dateStyle: 'medium',
        timeStyle: 'medium',
        hour12: false,
      }).format(new Date(value))
    : '无匹配请求';
const reasons: Record<NonNullable<TrafficStatus['reason']>, string> = {
  'disk-space': '磁盘可用空间不足',
  'input-limit': '日志超过输入上限',
  'output-limit': '报表超过容量上限',
  'workspace-limit': '诊断工作区超过容量上限',
  rotation: '日志轮转时输入发生变化',
  'invalid-input': '日志格式或内容无效',
  goaccess: '统计程序运行失败',
  timeout: '统计任务超时',
  memory: '统计任务达到内存上限',
  interrupted: '统计任务被中断',
  io: '诊断文件读写失败',
  'unsupported-runtime': '运行环境未满足资源限制',
  overlap: '已有统计任务运行',
};

function Attempt({ status }: { status: TrafficStatus | null }) {
  if (!status) return null;
  return (
    <p
      className={status.outcome === 'success' ? 'traffic-attempt' : 'traffic-warning'}
      role="status"
    >
      最近尝试：{dateTime(status.attemptedAt)} ·{' '}
      {status.outcome === 'success' ? '成功' : status.outcome === 'skipped' ? '已跳过' : '失败'}
      {status.reason && ` · ${reasons[status.reason]}`}
    </p>
  );
}

type DisplayRow = TrafficMetrics & { label: string; visitors?: number };
function MetricsTable({
  title,
  column,
  rows,
  limit,
  reachedLimit,
  chronological = false,
  extra,
}: {
  title: string;
  column: string;
  rows: DisplayRow[];
  limit: number;
  reachedLimit: boolean;
  chronological?: boolean;
  extra?: { title: string; render: (row: DisplayRow) => ReactNode };
}) {
  const ordered = [...rows].sort(
    chronological
      ? (a, b) => a.label.localeCompare(b.label)
      : (a, b) => b.requests - a.requests || a.label.localeCompare(b.label),
  );
  return (
    <section className="traffic-table-panel">
      <h3>{title}</h3>
      {reachedLimit && (
        <p className="traffic-limit">最多显示 {limit} 项，可能有更多；总量包含未显示的项目。</p>
      )}
      {!rows.length ? (
        <p>此面板暂无记录。</p>
      ) : (
        <div
          className="traffic-table-scroll"
          role="region"
          aria-label={`${title}表格`}
          tabIndex={0}
        >
          <table>
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                <th scope="col">{column}</th>
                {extra && (
                  <th scope="col" className="traffic-geo-heading">
                    {extra.title}
                  </th>
                )}
                <th scope="col">请求数</th>
                <th scope="col">记录的响应字节</th>
                <th scope="col">平均耗时（毫秒）</th>
              </tr>
            </thead>
            <tbody>
              {ordered.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {extra && <td className="traffic-geo-cell">{extra.render(row)}</td>}
                  <td>{number.format(row.requests)}</td>
                  <td>{number.format(row.bytes)} B</td>
                  <td>{number.format(Math.round(row.avgTimeMs * 100) / 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Location({ location }: { location: TrafficLocation }) {
  if (location.kind !== 'known')
    return (
      <span className="traffic-location">
        {location.kind === 'non-public' ? '非公网地址' : '未知地区'}
      </span>
    );
  return (
    <span className="traffic-location">
      {[location.country, location.province, location.city].filter(Boolean).join(' / ')}
      {location.precision !== 'city' && (
        <small>{location.precision === 'province' ? '仅省级' : '仅国家'}</small>
      )}
    </span>
  );
}

function GeographyNote({ geo }: { geo: TrafficGeolocation | undefined }) {
  if (!geo || geo.availability !== 'ready')
    return (
      <p className="traffic-geography-note" role="status">
        {!geo
          ? '此报表尚未生成地理信息；后续受限统计成功后显示。'
          : geo.availability === 'disabled'
            ? '地理信息未启用；基础请求统计仍可查看。'
            : '地理信息暂不可用；基础请求统计仍可查看，本次未计算未知地区数量。'}
      </p>
    );
  return (
    <div className="traffic-geography-note">
      <p>
        IP
        归属地是网络出口的近似位置，VPN、代理、机房和数据库版本会影响准确性，不能定位个人或住宅。地区统计按请求计数，不代表人数。
      </p>
      <p>
        离线来源：
        <a href="https://github.com/lionsoul2014/ip2region" target="_blank" rel="noreferrer">
          ip2region
        </a>{' '}
        · 版本 {geo.dataset!.id}；IPv4 构建：{dateTime(geo.dataset!.ipv4.builtAt)}；IPv6 构建：
        {dateTime(geo.dataset!.ipv6.builtAt)}。读取页面不会查询 IP 或更新统计。
      </p>
    </div>
  );
}

function PathRegions({
  geo,
  path,
  total,
}: {
  geo: TrafficGeolocation;
  path: string;
  total: number;
}) {
  const group = geo.paths!.find((row) => row.path === path)!;
  return (
    <div className="traffic-path-regions">
      {!group.regions.items.length ? (
        <span>暂无已知地区</span>
      ) : (
        <ol>
          {group.regions.items.map((row, index) => (
            <li key={index}>
              <Location location={row.location} />
              <span className="traffic-geo-count">
                {number.format(row.requests)} 次 · {percent(row.requests, total)}
              </span>
            </li>
          ))}
        </ol>
      )}
      <small>占该路径全部请求；未知请求：{number.format(group.unknownRequests)}</small>
      {group.regions.reachedLimit && <small>其余已知地区未列出。</small>}
    </div>
  );
}

function RegionRanking({ geo, total }: { geo: TrafficGeolocation; total: number }) {
  const regions = geo.regions!;
  return (
    <section className="traffic-table-panel">
      <h3>来源地区排行</h3>
      <p className="traffic-limit">
        按请求数排名，最多显示 {regions.limit} 项。已知地区请求：
        {number.format(geo.locatedRequests!)}；未知请求：{number.format(geo.unknownRequests!)}（
        {percent(geo.unknownRequests!, total)}）。比例占全部请求，包含未知请求及未展示地区。
      </p>
      {regions.reachedLimit && (
        <p className="traffic-limit">其余已知地区未列出；总量包含未显示的项目。</p>
      )}
      {!regions.items.length ? (
        <p>此面板暂无已知地区。</p>
      ) : (
        <div
          className="traffic-table-scroll"
          role="region"
          aria-label="来源地区排行表格"
          tabIndex={0}
        >
          <table>
            <caption className="sr-only">来源地区排行</caption>
            <thead>
              <tr>
                <th scope="col">归属地区</th>
                <th scope="col">请求数</th>
                <th scope="col">占全部请求</th>
                <th scope="col">记录的响应字节</th>
              </tr>
            </thead>
            <tbody>
              {regions.items.map((row, index) => (
                <tr key={index}>
                  <th scope="row">
                    <Location location={row.location} />
                  </th>
                  <td>{number.format(row.requests)}</td>
                  <td>{percent(row.requests, total)}</td>
                  <td>{number.format(row.bytes)} B</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function TrafficReport({
  data,
  now = Date.now(),
}: {
  data: TrafficDiagnostics;
  now?: number;
}) {
  const report = data.snapshot;
  const error = data.availability === 'invalid' || data.availability === 'unavailable';
  if (!report)
    return (
      <div className="traffic-empty" role={error ? 'alert' : 'status'}>
        <h3>
          {data.availability === 'disabled'
            ? '访问诊断尚未启用'
            : error
              ? '报表读取失败'
              : '报表尚未生成'}
        </h3>
        <p>
          {data.availability === 'disabled'
            ? '需要先完成服务器采集和受限调度配置。'
            : error
              ? '快照不可读或未通过校验，请检查诊断任务状态。'
              : '首次统计成功后会在这里显示；此状态不代表没有访问。'}
        </p>
        <Attempt status={data.lastAttempt} />
      </div>
    );
  const { panels, summary } = report;
  const geo = report.geolocation?.availability === 'ready' ? report.geolocation : null;
  const ipLocations = new Map(geo?.ips?.map((row) => [row.ip, row.location]));
  const stale = data.stale || now - Date.parse(report.generatedAt) > 2 * 60 * 60 * 1000;
  return (
    <div className="traffic-report">
      <div className="traffic-period">
        <h3>最近 7 天 · 北京时间</h3>
        <span className={stale ? 'traffic-warning' : 'traffic-fresh'}>
          {stale ? '已陈旧 · 超过两小时未更新' : '最近成功报表'}
        </span>
      </div>
      {error && (
        <p className="traffic-warning" role="alert">
          报表读取失败：最新任务状态不可读，以下为上次成功数据。
        </p>
      )}
      <dl className="traffic-metadata">
        <div>
          <dt>统计窗口</dt>
          <dd>
            {dateTime(report.windowStart)} — {dateTime(report.windowEnd)}
          </dd>
        </div>
        <div>
          <dt>独立采集起点</dt>
          <dd>{dateTime(report.collectionStartedAt)}</dd>
        </div>
        <div>
          <dt>数据截至</dt>
          <dd>{dateTime(report.dataThrough)}</dd>
        </div>
        <div>
          <dt>上次生成</dt>
          <dd>{dateTime(report.generatedAt)}（Asia/Shanghai）</dd>
        </div>
      </dl>
      <Attempt status={data.lastAttempt} />
      <dl className="traffic-summary">
        <div>
          <dt>请求数</dt>
          <dd>{number.format(summary.requests)}</dd>
        </div>
        <div>
          <dt>近似访客</dt>
          <dd>{number.format(summary.visitors)}</dd>
        </div>
        <div>
          <dt>记录的响应字节</dt>
          <dd>
            {number.format(summary.bytes)} <small>B</small>
          </dd>
        </div>
        <div>
          <dt>错误请求（4xx / 5xx）</dt>
          <dd>{number.format(summary.errorRequests)}</dd>
        </div>
      </dl>
      {summary.requests === 0 && <p role="status">统计完成，此时间范围内没有匹配请求。</p>}
      <details className="traffic-coverage" open>
        <summary>统计范围与口径</summary>
        <p>
          IP 不等于人数。近似访客按 IP + 日期 +
          浏览器标识计算，不是跨日去重人数。机器人、站主访问和发布测试均可能计入。
        </p>
        <p>
          仅统计博客 HTTPS 独立日志；媒体 /media/
          未采集，响应字节不代表全站带宽。浏览器缓存和站内前端跳转会影响请求数量，请求数不等于阅读次数。
        </p>
        <p>
          排除诊断接口 /api/traffic-diagnostics 及子路径。初期不足 7
          天时，以独立采集起点为准；不导入历史混合日志。
        </p>
        <p>
          本次读取 {report.source.inputFiles} 个日志文件；拒绝{' '}
          {number.format(report.source.rejectedRecords)}{' '}
          条无效记录。每小时离线更新；重新读取只获取已有报表。
        </p>
      </details>
      <GeographyNote geo={report.geolocation} />
      <MetricsTable
        title="每日请求趋势"
        column="日期（北京时间）"
        {...panels.days}
        rows={panels.days.items.map((row) => ({ ...row, label: row.date }))}
        chronological
      />
      <MetricsTable
        title="来源 IP 排名"
        column="IP 地址"
        {...panels.ips}
        rows={panels.ips.items.map((row) => ({ ...row, label: row.ip }))}
        extra={
          geo
            ? {
                title: '归属地区',
                render: (row) => <Location location={ipLocations.get(row.label)!} />,
              }
            : undefined
        }
      />
      <MetricsTable
        title="热门请求路径"
        column="请求路径"
        {...panels.paths}
        rows={panels.paths.items.map((row) => ({ ...row, label: row.path }))}
        extra={
          geo
            ? {
                title: '主要来源地区 Top 3',
                render: (row) => <PathRegions geo={geo} path={row.label} total={row.requests} />,
              }
            : undefined
        }
      />
      {geo && <RegionRanking geo={geo} total={summary.requests} />}
      <MetricsTable
        title="HTTP 状态分布"
        column="状态码"
        {...panels.statuses}
        rows={panels.statuses.items.map((row) => ({ ...row, label: String(row.status) }))}
      />
      <MetricsTable
        title="错误路径排名（4xx / 5xx）"
        column="错误请求路径"
        {...panels.errors}
        rows={panels.errors.items.map((row) => ({ ...row, label: row.path }))}
      />
    </div>
  );
}

export function TrafficDiagnosticsPanel({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [data, setData] = useState<TrafficDiagnostics | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    void api
      .trafficDiagnostics()
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        if (cause instanceof ApiError && cause.code === 'UNAUTHENTICATED') {
          setData(null);
          onSessionExpired();
          return;
        }
        setError('报表加载失败，请重试。已有数据保留其原始更新时间。');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, onSessionExpired]);
  return (
    <section className="admin-panel traffic-diagnostics" aria-label="访问诊断" aria-busy={loading}>
      <header className="traffic-header">
        <div>
          <h2>访问诊断</h2>
          <p>查看博客请求与来源，了解最近的访问情况。</p>
        </div>
        <button type="button" disabled={loading} onClick={() => setAttempt((n) => n + 1)}>
          重新读取报表
        </button>
      </header>
      {loading && <p role="status">正在读取报表…</p>}
      {error && (
        <p role="alert" className="traffic-warning">
          {error}
        </p>
      )}
      {data && <TrafficReport data={data} now={now} />}
    </section>
  );
}
