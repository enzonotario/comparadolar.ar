/**
 * Site traffic (visits, users, page views) for the public JSON, queried from the GA4 Data API.
 *
 * Only aggregates are requested: no user-level dimensions, and geography only down to
 * country and region (province).
 *
 * Unique users are not additive, so each file uses GA's own number for its period:
 * - `traffic-daily.json`: `date` rows, users unique per day.
 * - `traffic-monthly.json`: `yearMonth` rows, users unique per month.
 * - `traffic-summary.json`: one named date range per rolling window (7/30/90 days, all time),
 *   users unique per window. Never derived from daily or monthly rows.
 */
import {
  sectionForPath,
  trafficSectionLabel,
  type TrafficSectionKey,
} from "../app/lib/traffic-sections";
import {
  dimensionValue,
  metricNumber,
  runReportRows,
  type ReportClient,
  type ReportRow,
} from "./analytics-ga";

/** GA4 rejects earlier start dates; GA clamps to the property's first data. */
export const GA4_EARLIEST_DATE = "2015-08-14";

export const TRAFFIC_METRICS = [
  "activeUsers",
  "newUsers",
  "sessions",
  "screenPageViews",
  "engagedSessions",
  "averageSessionDuration",
  "engagementRate",
] as const;

const metricsRequest = TRAFFIC_METRICS.map((name) => ({ name }));

export interface TrafficMetrics {
  activeUsers: number;
  newUsers: number;
  sessions: number;
  pageViews: number;
  engagedSessions: number;
  /** Seconds. */
  averageSessionDuration: number;
  /** 0–1. */
  engagementRate: number;
}

export interface DailyTraffic extends TrafficMetrics {
  /** YYYYMMDD */
  date: string;
}

export interface MonthlyTraffic extends TrafficMetrics {
  /** YYYYMM */
  yearMonth: string;
}

function num(value: string | null | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Metric values in `TRAFFIC_METRICS` order → typed metrics. */
export function parseTrafficMetrics(
  values: Array<{ value?: string | null }> | null | undefined,
): TrafficMetrics {
  const v = values ?? [];
  return {
    activeUsers: Math.round(num(v[0]?.value)),
    newUsers: Math.round(num(v[1]?.value)),
    sessions: Math.round(num(v[2]?.value)),
    pageViews: Math.round(num(v[3]?.value)),
    engagedSessions: Math.round(num(v[4]?.value)),
    averageSessionDuration: num(v[5]?.value),
    engagementRate: num(v[6]?.value),
  };
}

export interface TrafficMetricsJson {
  active_users: number;
  new_users: number;
  sessions: number;
  page_views: number;
  engaged_sessions: number;
  avg_session_duration: number;
  engagement_rate: number;
}

export function toMetricsJson(metrics: TrafficMetrics): TrafficMetricsJson {
  return {
    active_users: metrics.activeUsers,
    new_users: metrics.newUsers,
    sessions: metrics.sessions,
    page_views: metrics.pageViews,
    engaged_sessions: metrics.engagedSessions,
    avg_session_duration: Math.round(metrics.averageSessionDuration * 10) / 10,
    engagement_rate: Math.round(metrics.engagementRate * 1000) / 1000,
  };
}

export function toDailyJson(rows: DailyTraffic[]) {
  return rows.map((row) => ({ date: row.date, ...toMetricsJson(row) }));
}

export function toMonthlyJson(rows: MonthlyTraffic[]) {
  return rows.map((row) => ({
    year_month: row.yearMonth,
    ...toMetricsJson(row),
  }));
}

/** `2026-12-12` → `2026-12-01`. */
export function monthStart(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}

/** Per-day metrics for the whole range (`date` rows). Days without sessions are left out. */
export async function fetchDailyTraffic(
  client: ReportClient,
  property: string,
  startDate: string,
  endDate: string,
): Promise<DailyTraffic[]> {
  const rows = await runReportRows(client, {
    property,
    dateRanges: [{ startDate, endDate }],
    dimensions: [{ name: "date" }],
    metrics: metricsRequest,
  });
  return rows
    .map((row) => ({
      date: dimensionValue(row, 0),
      ...parseTrafficMetrics(row.metricValues),
    }))
    .filter((row) => /^\d{8}$/.test(row.date))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Per-month metrics. The range starts on the first day of `startDate`'s month so every month
 * is complete (or month-to-date for the current one): a range that starts mid-month would
 * under-count that month's unique users.
 */
export async function fetchMonthlyTraffic(
  client: ReportClient,
  property: string,
  startDate: string,
  endDate: string,
): Promise<MonthlyTraffic[]> {
  const rows = await runReportRows(client, {
    property,
    dateRanges: [{ startDate: monthStart(startDate), endDate }],
    dimensions: [{ name: "yearMonth" }],
    metrics: metricsRequest,
  });
  return rows
    .map((row) => ({
      yearMonth: dimensionValue(row, 0),
      ...parseTrafficMetrics(row.metricValues),
    }))
    .filter((row) => /^\d{6}$/.test(row.yearMonth))
    .sort((a, b) => a.yearMonth.localeCompare(b.yearMonth));
}

// ---------------------------------------------------------------------------
// Rolling windows
// ---------------------------------------------------------------------------

export type TrafficWindowKey = "7d" | "30d" | "90d" | "all";

export const TRAFFIC_WINDOWS: ReadonlyArray<{
  key: TrafficWindowKey;
  days?: number;
  label: string;
}> = [
  { key: "7d", days: 7, label: "Últimos 7 días" },
  { key: "30d", days: 30, label: "Últimos 30 días" },
  { key: "90d", days: 90, label: "Últimos 90 días" },
  { key: "all", label: "Desde el inicio" },
];

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function compactDate(iso: string): string {
  return iso.replaceAll("-", "");
}

/** `20261212` → `2026-12-12`; undefined for anything else. */
export function ymdToIsoDate(ymd: string | undefined): string | undefined {
  return ymd && /^\d{8}$/.test(ymd)
    ? `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`
    : undefined;
}

export interface DateWindow {
  key: TrafficWindowKey;
  label: string;
  startDate: string;
  endDate: string;
}

/**
 * Windows end yesterday so the last day is complete. `earliest` (ISO) is the first day with
 * data, used for the all-time window.
 */
export function trafficWindows(today: Date, earliest?: string): DateWindow[] {
  const end = addDays(today, -1);
  return TRAFFIC_WINDOWS.map((window) => ({
    key: window.key,
    label: window.label,
    startDate: window.days
      ? isoDate(addDays(end, -(window.days - 1)))
      : (earliest ?? GA4_EARLIEST_DATE),
    endDate: isoDate(end),
  }));
}

/**
 * The period right before each day-based window, with the same length, for the "vs previous
 * period" deltas. Windows whose previous period starts before `earliest` (ISO, first day with
 * data) are left out, so a delta is never computed against missing history.
 */
export function previousTrafficWindows(
  windows: DateWindow[],
  earliest?: string,
): DateWindow[] {
  return windows.flatMap((window) => {
    const days = TRAFFIC_WINDOWS.find((item) => item.key === window.key)?.days;
    if (!days) return [];
    const end = addDays(new Date(`${window.startDate}T00:00:00Z`), -1);
    const startDate = isoDate(addDays(end, -(days - 1)));
    if (!earliest || startDate < earliest) return [];
    return [{ ...window, startDate, endDate: isoDate(end) }];
  });
}

/** One request with a named date range per window (GA4 allows up to 4). */
export async function fetchTrafficWindows(
  client: ReportClient,
  property: string,
  windows: DateWindow[],
) {
  const rows = await runReportRows(client, {
    property,
    dateRanges: windows.map((window) => ({
      name: window.key,
      startDate: window.startDate,
      endDate: window.endDate,
    })),
    metrics: metricsRequest,
  });
  const byKey = new Map(
    rows.map((row) => [
      row.dimensionValues?.[0]?.value ?? "",
      parseTrafficMetrics(row.metricValues),
    ]),
  );
  return windows.map((window) => {
    const metrics = byKey.get(window.key) ?? parseTrafficMetrics([]);
    return {
      key: window.key,
      label: window.label,
      start_date: compactDate(window.startDate),
      end_date: compactDate(window.endDate),
      ...toMetricsJson(metrics),
      pages_per_session:
        metrics.sessions > 0
          ? Math.round((metrics.pageViews / metrics.sessions) * 100) / 100
          : 0,
    };
  });
}

// ---------------------------------------------------------------------------
// Breakdowns
// ---------------------------------------------------------------------------

export interface PageRow {
  path: string;
  pageViews: number;
  activeUsers: number;
}

export async function fetchPages(
  client: ReportClient,
  property: string,
  window: DateWindow,
): Promise<PageRow[]> {
  const rows = await runReportRows(client, {
    property,
    dateRanges: [{ startDate: window.startDate, endDate: window.endDate }],
    dimensions: [{ name: "pagePath" }],
    metrics: [{ name: "screenPageViews" }, { name: "activeUsers" }],
    orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
    limit: 10000,
  });
  return rows.map((row: ReportRow) => ({
    path: row.dimensionValues?.[0]?.value ?? "",
    pageViews: Math.round(metricNumber(row, 0)),
    activeUsers: Math.round(metricNumber(row, 1)),
  }));
}

/**
 * Page views per site section. Only views are aggregated: users of different pages overlap,
 * so summing them would not give unique users.
 */
export function buildSections(pages: PageRow[]) {
  const totals = new Map<TrafficSectionKey, { views: number; pages: number }>();
  let all = 0;
  for (const page of pages) {
    const key = sectionForPath(page.path);
    const entry = totals.get(key) ?? { views: 0, pages: 0 };
    entry.views += page.pageViews;
    entry.pages += 1;
    totals.set(key, entry);
    all += page.pageViews;
  }
  return [...totals.entries()]
    .map(([section, entry]) => ({
      section,
      label: trafficSectionLabel(section),
      page_views: entry.views,
      share: all > 0 ? Math.round((entry.views / all) * 10000) / 10000 : 0,
      pages: entry.pages,
    }))
    .sort((a, b) => b.page_views - a.page_views);
}

/**
 * Top individual pages. Paths outside known sections are left out (they can be mistyped or
 * spam URLs); they still count in the `otras` section total.
 */
export function buildTopPages(pages: PageRow[], limit = 50) {
  return pages
    .map((page) => ({ ...page, section: sectionForPath(page.path) }))
    .filter((page) => page.section !== "otras" && page.path.startsWith("/"))
    .sort((a, b) => b.pageViews - a.pageViews)
    .slice(0, limit)
    .map((page) => ({
      path: page.path,
      section: page.section,
      page_views: page.pageViews,
      active_users: page.activeUsers,
    }));
}

export type BreakdownDimension =
  | "deviceCategory"
  | "sessionDefaultChannelGroup"
  | "countryId"
  | "newVsReturning"
  | "operatingSystem"
  | "landingPage"
  | "hour";

export interface BreakdownRow {
  key: string;
  active_users: number;
  sessions: number;
  page_views: number;
}

const BREAKDOWN_METRICS = [
  { name: "activeUsers" },
  { name: "sessions" },
  { name: "screenPageViews" },
];

function breakdownMetrics(row: ReportRow) {
  return {
    active_users: Math.round(metricNumber(row, 0)),
    sessions: Math.round(metricNumber(row, 1)),
    page_views: Math.round(metricNumber(row, 2)),
  };
}

/** Users, sessions and views per value of one dimension, top `limit` by sessions. */
/**
 * Rows with the same key summed, top by sessions. GA reports an unset dimension as `''` on
 * fresh days and `(not set)` on processed ones; both map to `(not set)` and must be one row.
 * Users are summed as an approximation (a user may appear in both raw rows).
 */
export function mergeBreakdownRows<T extends BreakdownRow>(
  rows: readonly T[],
  identity: (row: T) => string = (row) => row.key,
): T[] {
  const merged = new Map<string, T>();
  for (const row of rows) {
    const id = identity(row);
    const current = merged.get(id);
    if (!current) {
      merged.set(id, { ...row });
      continue;
    }
    current.active_users += row.active_users;
    current.sessions += row.sessions;
    current.page_views += row.page_views;
  }
  return [...merged.values()].sort((a, b) => b.sessions - a.sessions);
}

export async function fetchBreakdown(
  client: ReportClient,
  property: string,
  dimension: BreakdownDimension,
  window: DateWindow,
  limit = 50,
): Promise<BreakdownRow[]> {
  const rows = await runReportRows(client, {
    property,
    dateRanges: [{ startDate: window.startDate, endDate: window.endDate }],
    dimensions: [{ name: dimension }],
    metrics: BREAKDOWN_METRICS,
    orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    limit,
  });
  return mergeBreakdownRows(
    rows.map((row) => ({
      key: row.dimensionValues?.[0]?.value || "(not set)",
      ...breakdownMetrics(row),
    })),
  );
}

export interface RegionRow extends BreakdownRow {
  /** ISO 3166-1 alpha-2 code (`AR`). */
  country: string;
}

/** Regions (provinces/states, GA's English names) with their country code, top by sessions. */
export async function fetchRegions(
  client: ReportClient,
  property: string,
  window: DateWindow,
  limit = 30,
): Promise<RegionRow[]> {
  const rows = await runReportRows(client, {
    property,
    dateRanges: [{ startDate: window.startDate, endDate: window.endDate }],
    dimensions: [{ name: "region" }, { name: "countryId" }],
    metrics: BREAKDOWN_METRICS,
    orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    limit,
  });
  return mergeBreakdownRows(
    rows.map((row) => ({
      key: row.dimensionValues?.[0]?.value || "(not set)",
      country: row.dimensionValues?.[1]?.value || "(not set)",
      ...breakdownMetrics(row),
    })),
    (row) => `${row.country}\u0000${row.key}`,
  );
}

/**
 * The 24 hours of the day (GA property time zone), zero-filled and in order. Users are unique
 * per hour bucket only.
 */
export function buildHours(rows: readonly BreakdownRow[]) {
  const byHour = new Map<number, BreakdownRow>();
  for (const row of rows) {
    const hour = Number(row.key);
    if (Number.isInteger(hour) && hour >= 0 && hour < 24) byHour.set(hour, row);
  }
  return Array.from({ length: 24 }, (_, hour) => {
    const row = byHour.get(hour);
    return {
      hour,
      active_users: row?.active_users ?? 0,
      sessions: row?.sessions ?? 0,
      page_views: row?.page_views ?? 0,
    };
  });
}

/**
 * Top landing pages (first page of each session) with their section. Like `buildTopPages`,
 * paths outside known sections are left out.
 */
export function buildLandingPages(rows: readonly BreakdownRow[], limit = 20) {
  return rows
    .map((row) => ({ ...row, section: sectionForPath(row.key) }))
    .filter((row) => row.section !== "otras" && row.key.startsWith("/"))
    .sort((a, b) => b.sessions - a.sessions)
    .slice(0, limit)
    .map((row) => ({
      path: row.key,
      section: row.section,
      sessions: row.sessions,
      active_users: row.active_users,
      page_views: row.page_views,
    }));
}

/**
 * Per-window payloads for a breakdown endpoint. The 30-day payload is also kept at the top
 * level (same shape as comparatasas.ar); `windows` holds every period.
 */
export function windowedPayload<T extends object>(
  entries: ReadonlyArray<{ window: DateWindow; payload: T }>,
  defaultKey: TrafficWindowKey = "30d",
) {
  const windows = Object.fromEntries(
    entries.map(({ window, payload }) => [
      window.key,
      {
        key: window.key,
        label: window.label,
        start_date: compactDate(window.startDate),
        end_date: compactDate(window.endDate),
        ...payload,
      },
    ]),
  );
  const fallback =
    entries.find((entry) => entry.window.key === defaultKey) ?? entries[0];
  if (!fallback) return { windows };
  return {
    start_date: compactDate(fallback.window.startDate),
    end_date: compactDate(fallback.window.endDate),
    ...fallback.payload,
    windows,
  };
}
