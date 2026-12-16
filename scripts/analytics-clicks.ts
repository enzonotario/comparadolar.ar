/**
 * Outbound-click deduplication shared by every public analytics endpoint.
 *
 * GA4 reports three events per (date, link URL, page):
 * - `click`: GA4 Enhanced Measurement's automatic outbound-link click. It fires for every link
 *   to another domain, including provider and sponsor links that also send their own event.
 * - `provider_click`: sent by the site for provider links (`useAnalytics`).
 * - `sponsor_click`: sent by the site for sponsor banners (plain `target="_blank"` anchors, so
 *   they also trigger the automatic `click`).
 *
 * Summing all events double counts every provider/sponsor click. Per (date, resolved provider)
 * the outbound clicks are:
 *
 *   max(click, provider_click + sponsor_click)
 *
 * The explicit events keep their own category; the automatic clicks in excess of them (links
 * without an explicit event, or clients that only sent `click`) take the category of the page
 * they came from (see `scripts/analytics-categories.ts`).
 *
 * A sponsor is a provider too: every output reports `sponsor_click` as `provider_click`
 * (`reportedEventName`) and takes the provider's own category (`resolveCategory`).
 */
import {
  ANALYTICS_CATEGORY,
  analyticsSectionLabel,
  sectionForCategory,
} from "../app/lib/analytics-categories";
import { resolveCategory } from "./analytics-categories";

export interface EventRow {
  /** YYYYMMDD */
  date: string;
  eventName: string;
  /** Outbound link URL (GA4 `linkUrl`); empty when GA did not report one. */
  providerUrl: string;
  /** Page where the click happened (GA4 `pagePath`); empty when not reported. */
  pagePath: string;
  /** `customEvent:content_type`; empty when the custom dimension is not registered. */
  contentType: string;
  /** `customEvent:section`; empty when the custom dimension is not registered. */
  section: string;
  clicks: number;
}

export type ClickSource = "provider_click" | "click";

/** Event name in the public data: `sponsor_click` counts as `provider_click`. */
export function reportedEventName(eventName: string): string {
  return eventName === "sponsor_click" ? "provider_click" : eventName;
}

/** A slice of deduplicated outbound clicks. `source: 'click'` = automatic clicks not covered by an explicit event. */
export interface OutboundClick {
  date: string;
  /** Resolved provider name, or null when the event had no link URL. */
  provider: string | null;
  category: string;
  source: ClickSource;
  clicks: number;
}

/** What the dedupe needs from `createProviderDirectory`. */
export interface ProviderLookup {
  resolve(url: string): string;
  categoriesOf(name: string): readonly string[];
}

const EXPLICIT_EVENTS = new Set<string>(["provider_click", "sponsor_click"]);

interface Group {
  date: string;
  provider: string | null;
  explicit: Map<string, OutboundClick>;
  explicitByCategory: Map<string, number>;
  explicitTotal: number;
  automaticByCategory: Map<string, number>;
  automaticTotal: number;
}

function addTo<K>(map: Map<K, number>, key: K, value: number) {
  map.set(key, (map.get(key) ?? 0) + value);
}

/**
 * Splits `total` across categories proportionally to `weights` with integer results that add
 * up to `total` (largest remainder; ties by category name, so the output is deterministic).
 */
export function allocateRemainder(
  total: number,
  weights: ReadonlyMap<string, number>,
): Map<string, number> {
  const result = new Map<string, number>();
  const sum = [...weights.values()].reduce((acc, value) => acc + value, 0);
  if (total <= 0 || sum <= 0) return result;
  const shares = [...weights.entries()]
    .filter(([, weight]) => weight > 0)
    .map(([category, weight]) => {
      const exact = (total * weight) / sum;
      return {
        category,
        floor: Math.floor(exact),
        fraction: exact - Math.floor(exact),
      };
    });
  let left = total - shares.reduce((acc, share) => acc + share.floor, 0);
  shares.sort(
    (a, b) => b.fraction - a.fraction || a.category.localeCompare(b.category),
  );
  for (const share of shares) {
    const extra = left > 0 ? 1 : 0;
    left -= extra;
    if (share.floor + extra > 0)
      result.set(share.category, share.floor + extra);
  }
  return result;
}

/**
 * Deduplicates raw event rows into outbound clicks, per (date, resolved provider).
 *
 * The total per group is `max(automatic, explicit)`. When the automatic clicks exceed the
 * explicit ones, the excess is split across categories by how much each category's automatic
 * clicks exceed its explicit ones (both events of one click share the page, so they share the
 * category).
 *
 * Tradeoff: `max` assumes the automatic `click` covers every explicit event. That holds for
 * anchors (all provider/sponsor links). If explicit events ever fire without an automatic
 * `click` (blocked enhanced measurement) on a day that also has automatic-only clicks, `max`
 * undercounts by the smaller of the two; it never double counts.
 *
 * Event names other than the explicit ones are treated as automatic clicks.
 */
export function dedupeOutboundClicks(
  rows: readonly EventRow[],
  providers: ProviderLookup,
): OutboundClick[] {
  const groups = new Map<string, Group>();

  for (const row of rows) {
    const clicks = Number(row.clicks) || 0;
    if (clicks <= 0) continue;

    const url = (row.providerUrl ?? "").trim();
    const provider = url ? providers.resolve(url) : null;

    const key = `${row.date}\u0000${provider ?? ""}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        date: row.date,
        provider,
        explicit: new Map(),
        explicitByCategory: new Map(),
        explicitTotal: 0,
        automaticByCategory: new Map(),
        automaticTotal: 0,
      };
      groups.set(key, group);
    }

    const isExplicit = EXPLICIT_EVENTS.has(row.eventName);
    const category = resolveCategory({
      eventName: isExplicit ? row.eventName : "click",
      providerName: provider ?? "",
      url,
      contentType: row.contentType,
      section: row.section,
      pagePath: row.pagePath,
      providerCategories: provider ? providers.categoriesOf(provider) : [],
    });

    if (!isExplicit) {
      addTo(group.automaticByCategory, category, clicks);
      group.automaticTotal += clicks;
      continue;
    }

    const source = reportedEventName(row.eventName) as ClickSource;
    const sliceKey = `${source}\u0000${category}`;
    const slice = group.explicit.get(sliceKey);
    if (slice) slice.clicks += clicks;
    else {
      group.explicit.set(sliceKey, {
        date: row.date,
        provider,
        category,
        source,
        clicks,
      });
    }
    addTo(group.explicitByCategory, category, clicks);
    group.explicitTotal += clicks;
  }

  const result: OutboundClick[] = [];
  for (const group of groups.values()) {
    result.push(...group.explicit.values());
    const remainder = group.automaticTotal - group.explicitTotal;
    if (remainder <= 0) continue;
    const excess = new Map<string, number>();
    for (const [category, automatic] of group.automaticByCategory) {
      excess.set(
        category,
        Math.max(0, automatic - (group.explicitByCategory.get(category) ?? 0)),
      );
    }
    const allocation = allocateRemainder(remainder, excess);
    for (const [category, clicks] of [...allocation.entries()].sort(
      ([a], [b]) => a.localeCompare(b),
    )) {
      result.push({
        date: group.date,
        provider: group.provider,
        category,
        source: "click",
        clicks,
      });
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Endpoint builders. All click totals come from `dedupeOutboundClicks`.
// ---------------------------------------------------------------------------

function withProvider(clicks: readonly OutboundClick[]) {
  return clicks.filter(
    (click): click is OutboundClick & { provider: string } => !!click.provider,
  );
}

/**
 * Clicks on providers only: friendly pages (`Página Amiga`) are partner sites, not providers,
 * so the overall rankings leave them out. Their clicks stay in the per-section/category views.
 */
function productClicks(clicks: readonly OutboundClick[]) {
  return withProvider(clicks).filter(
    (click) => click.category !== ANALYTICS_CATEGORY.paginaAmiga,
  );
}

/** Most recent `count` dates present in the data, newest first. */
function recentDates(
  clicks: readonly OutboundClick[],
  count: number,
): Set<string> {
  return new Set(
    [...new Set(clicks.map((click) => click.date))]
      .sort()
      .reverse()
      .slice(0, count),
  );
}

export function totalClicks(clicks: readonly OutboundClick[]): number {
  return clicks.reduce((sum, click) => sum + click.clicks, 0);
}

export function buildClicksByDate(clicks: readonly OutboundClick[], days = 30) {
  const dates = recentDates(clicks, days);
  const totals = new Map<string, number>();
  for (const click of clicks)
    if (dates.has(click.date)) addTo(totals, click.date, click.clicks);
  return [...totals.entries()]
    .map(([date, total_clicks]) => ({ date, total_clicks }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Deduplicated clicks per day split by source; sources add up to the daily total. */
export function buildDailyTrend(clicks: readonly OutboundClick[], days = 30) {
  const dates = recentDates(clicks, days);
  const totals = new Map<string, number>();
  for (const click of clicks) {
    if (dates.has(click.date))
      addTo(totals, `${click.date}|${click.source}`, click.clicks);
  }
  return [...totals.entries()]
    .map(([key, value]) => {
      const [date, event_type] = key.split("|") as [string, string];
      return { date, event_type, clicks: value };
    })
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        a.event_type.localeCompare(b.event_type),
    );
}

export function buildDailyTrendByCategory(
  clicks: readonly OutboundClick[],
  days = 30,
) {
  const providerClicks = withProvider(clicks);
  const dates = recentDates(providerClicks, days);
  const byDate = new Map<string, Record<string, number>>();
  for (const click of providerClicks) {
    if (!dates.has(click.date)) continue;
    const categories = byDate.get(click.date) ?? {};
    categories[click.category] =
      (categories[click.category] ?? 0) + click.clicks;
    byDate.set(click.date, categories);
  }
  return [...byDate.entries()]
    .map(([date, categories]) => ({
      date,
      categories,
      total: Object.values(categories).reduce((sum, value) => sum + value, 0),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

interface ProviderStats {
  provider: string;
  total_clicks: number;
  days_active: number;
}

function providerStats(
  clicks: readonly (OutboundClick & { provider: string })[],
): ProviderStats[] {
  const totals = new Map<string, number>();
  const days = new Map<string, Set<string>>();
  for (const click of clicks) {
    addTo(totals, click.provider, click.clicks);
    const set = days.get(click.provider) ?? new Set<string>();
    set.add(click.date);
    days.set(click.provider, set);
  }
  return [...totals.entries()]
    .map(([provider, total_clicks]) => ({
      provider,
      total_clicks,
      days_active: days.get(provider)?.size ?? 0,
    }))
    .sort(
      (a, b) =>
        b.total_clicks - a.total_clicks || a.provider.localeCompare(b.provider),
    );
}

export function buildClicksByProvider(clicks: readonly OutboundClick[]) {
  return providerStats(withProvider(clicks)).map(
    ({ provider, total_clicks }) => ({
      provider,
      total_clicks,
    }),
  );
}

export function buildTopProviders(
  clicks: readonly OutboundClick[],
  limit = 10,
) {
  return providerStats(productClicks(clicks)).slice(0, limit);
}

export function buildProviderTrend(clicks: readonly OutboundClick[]) {
  const totals = new Map<string, number>();
  for (const click of productClicks(clicks)) {
    addTo(totals, `${click.date}\u0000${click.provider}`, click.clicks);
  }
  return [...totals.entries()]
    .map(([key, value]) => {
      const [date, provider] = key.split("\u0000") as [string, string];
      return { date, provider, clicks: value };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.clicks - a.clicks);
}

/**
 * Deduplicated clicks per provider and source: `provider_click` (sponsor clicks included) is
 * the explicit event, `click` only the automatic clicks in excess of them. Sources add up to the
 * provider total. `avg_daily_clicks` is per day with clicks from that source.
 */
export function buildProviderComparison(clicks: readonly OutboundClick[]) {
  const totals = new Map<string, number>();
  const days = new Map<string, Set<string>>();
  for (const click of productClicks(clicks)) {
    const key = `${click.provider}\u0000${click.source}`;
    addTo(totals, key, click.clicks);
    const set = days.get(key) ?? new Set<string>();
    set.add(click.date);
    days.set(key, set);
  }
  return [...totals.entries()]
    .map(([key, total_clicks]) => {
      const [provider, event_type] = key.split("\u0000") as [
        string,
        ClickSource,
      ];
      const activeDays = days.get(key)?.size ?? 1;
      return {
        provider,
        event_type,
        total_clicks,
        avg_daily_clicks: Math.round((total_clicks / activeDays) * 100) / 100,
      };
    })
    .sort((a, b) => b.total_clicks - a.total_clicks);
}

export function buildClicksByCategory(clicks: readonly OutboundClick[]) {
  const categories = new Map<string, Map<string, number>>();
  for (const click of withProvider(clicks)) {
    const providers =
      categories.get(click.category) ?? new Map<string, number>();
    addTo(providers, click.provider, click.clicks);
    categories.set(click.category, providers);
  }
  return [...categories.entries()]
    .map(([category, providers]) => ({
      category,
      section: sectionForCategory(category),
      total_clicks: [...providers.values()].reduce(
        (sum, value) => sum + value,
        0,
      ),
      provider_count: providers.size,
      top_providers: [...providers.entries()]
        .map(([provider, value]) => ({ provider, clicks: value }))
        .sort((a, b) => b.clicks - a.clicks)
        .slice(0, 5),
    }))
    .sort((a, b) => b.total_clicks - a.total_clicks);
}

export function buildTopProvidersByCategory(clicks: readonly OutboundClick[]) {
  const byCategory = new Map<
    string,
    (OutboundClick & { provider: string })[]
  >();
  for (const click of withProvider(clicks)) {
    const list = byCategory.get(click.category) ?? [];
    list.push(click);
    byCategory.set(click.category, list);
  }
  return Object.fromEntries(
    [...byCategory.entries()].map(([category, list]) => [
      category,
      providerStats(list),
    ]),
  );
}

/** Raw event counts per event type (overlapping; not a click total); sponsor clicks are provider clicks. */
export function buildEventTypeTotals(rows: readonly EventRow[]) {
  const totals = new Map<string, number>();
  for (const row of rows)
    addTo(totals, reportedEventName(row.eventName), Number(row.clicks) || 0);
  return [...totals.entries()]
    .map(([event_type, total_clicks]) => ({ event_type, total_clicks }))
    .sort((a, b) => b.total_clicks - a.total_clicks);
}

// ---------------------------------------------------------------------------
// Site sections (`CATEGORY_SECTION` in app/lib/analytics-categories.ts).
// ---------------------------------------------------------------------------

/** Clicks per section with their category breakdown; providers deduplicated across categories. */
export function buildClicksBySection(clicks: readonly OutboundClick[]) {
  const sections = new Map<
    string,
    { categories: Map<string, number>; providers: Map<string, number> }
  >();
  for (const click of withProvider(clicks)) {
    const section = sectionForCategory(click.category);
    const entry = sections.get(section) ?? {
      categories: new Map(),
      providers: new Map(),
    };
    addTo(entry.categories, click.category, click.clicks);
    addTo(entry.providers, click.provider, click.clicks);
    sections.set(section, entry);
  }
  return [...sections.entries()]
    .map(([section, entry]) => ({
      section,
      label: analyticsSectionLabel(section),
      total_clicks: [...entry.categories.values()].reduce(
        (sum, value) => sum + value,
        0,
      ),
      provider_count: entry.providers.size,
      categories: [...entry.categories.entries()]
        .map(([category, value]) => ({ category, total_clicks: value }))
        .sort((a, b) => b.total_clicks - a.total_clicks),
      top_providers: [...entry.providers.entries()]
        .map(([provider, value]) => ({ provider, clicks: value }))
        .sort((a, b) => b.clicks - a.clicks)
        .slice(0, 5),
    }))
    .sort((a, b) => b.total_clicks - a.total_clicks);
}

export function buildDailyTrendBySection(
  clicks: readonly OutboundClick[],
  days = 30,
) {
  return buildDailyTrendByCategory(clicks, days).map(
    ({ date, categories, total }) => {
      const sections: Record<string, number> = {};
      for (const [category, value] of Object.entries(categories)) {
        const section = sectionForCategory(category);
        sections[section] = (sections[section] ?? 0) + value;
      }
      return { date, sections, total };
    },
  );
}

/** Full provider ranking per section; a provider in several categories of a section appears once. */
export function buildTopProvidersBySection(clicks: readonly OutboundClick[]) {
  const bySection = new Map<string, (OutboundClick & { provider: string })[]>();
  for (const click of withProvider(clicks)) {
    const section = sectionForCategory(click.category);
    const list = bySection.get(section) ?? [];
    list.push(click);
    bySection.set(section, list);
  }
  return Object.fromEntries(
    [...bySection.entries()].map(([section, list]) => [
      section,
      providerStats(list),
    ]),
  );
}

// ---------------------------------------------------------------------------
// Period windows (7d / 30d / 90d / all) for the dashboard's period selector.
// Each window filters the already deduplicated clicks by date, so the dedupe per
// (day, provider) is the same as in every other endpoint.
// ---------------------------------------------------------------------------

export interface ClickWindowRange {
  key: string;
  label: string;
  /** YYYYMMDD, inclusive. */
  startDate: string;
  /** YYYYMMDD, inclusive (last complete day). */
  endDate: string;
  /** The previous period of the same length, set only when the data covers it entirely. */
  previous?: { startDate: string; endDate: string };
}

export interface ClickWindowOptions {
  /** Providers kept in `provider_comparison` (by total clicks). */
  comparisonProviders?: number;
  /** Providers kept per category in `top_providers_by_category`. */
  providersPerCategory?: number;
}

function inRange(date: string, range: ClickWindowRange) {
  return date >= range.startDate && date <= range.endDate;
}

interface Bucket {
  total: number;
  sources: Record<string, number>;
  categories: Record<string, number>;
  providers: Set<string>;
}

/**
 * Deduplicated clicks per bucket (day or month) split by source and by category, plus the
 * number of distinct providers clicked in the bucket.
 */
function bucketClicks(
  clicks: readonly OutboundClick[],
  bucketOf: (date: string) => string,
) {
  const buckets = new Map<string, Bucket>();
  for (const click of clicks) {
    const key = bucketOf(click.date);
    const bucket = buckets.get(key) ?? {
      total: 0,
      sources: {},
      categories: {},
      providers: new Set<string>(),
    };
    bucket.total += click.clicks;
    bucket.sources[click.source] =
      (bucket.sources[click.source] ?? 0) + click.clicks;
    if (click.provider) {
      bucket.categories[click.category] =
        (bucket.categories[click.category] ?? 0) + click.clicks;
      bucket.providers.add(click.provider);
    }
    buckets.set(key, bucket);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([key, { providers, ...bucket }]) =>
        [key, { ...bucket, providers: providers.size }] as const,
    );
}

function uniqueProviders(clicks: readonly OutboundClick[]) {
  return new Set(clicks.map((click) => click.provider).filter(Boolean)).size;
}

function previousTotals(
  clicks: readonly OutboundClick[],
  { startDate, endDate }: { startDate: string; endDate: string },
) {
  const previousClicks = clicks.filter(
    (click) => click.date >= startDate && click.date <= endDate,
  );
  return {
    start_date: startDate,
    end_date: endDate,
    total_clicks: totalClicks(previousClicks),
    unique_providers: uniqueProviders(previousClicks),
  };
}

export function buildClickWindow(
  rows: readonly EventRow[],
  clicks: readonly OutboundClick[],
  range: ClickWindowRange,
  {
    comparisonProviders = 50,
    providersPerCategory = 25,
  }: ClickWindowOptions = {},
) {
  const windowRows = rows.filter((row) => inRange(row.date, range));
  const windowClicks = clicks.filter((click) => inRange(click.date, range));
  const byEventType = buildEventTypeTotals(windowRows);
  const topComparison = new Set(
    buildTopProviders(windowClicks, comparisonProviders).map(
      (row) => row.provider,
    ),
  );
  const byCategory = buildTopProvidersByCategory(windowClicks);

  return {
    key: range.key,
    label: range.label,
    start_date: range.startDate,
    end_date: range.endDate,
    total_clicks: totalClicks(windowClicks),
    total_events: byEventType.reduce((sum, row) => sum + row.total_clicks, 0),
    unique_providers: uniqueProviders(windowClicks),
    days_tracked: new Set(windowRows.map((row) => row.date)).size,
    /** Totals of the previous period of the same length, for the "vs" deltas. */
    previous: range.previous ? previousTotals(clicks, range.previous) : null,
    by_event_type: byEventType,
    clicks_by_category: buildClicksByCategory(windowClicks),
    top_providers: buildTopProviders(windowClicks, 10),
    top_providers_by_category: Object.fromEntries(
      Object.entries(byCategory).map(([category, list]) => [
        category,
        list.slice(0, providersPerCategory),
      ]),
    ),
    provider_comparison: buildProviderComparison(windowClicks).filter((row) =>
      topComparison.has(row.provider),
    ),
  };
}

/**
 * Aggregates per window plus the series for the daily chart: `daily` covers the
 * longest day-based window (90 days) and `monthly` the all-time window.
 */
export function buildClickWindows(
  rows: readonly EventRow[],
  clicks: readonly OutboundClick[],
  ranges: readonly ClickWindowRange[],
  options?: ClickWindowOptions,
) {
  const dayRanges = ranges.filter((range) => range.key !== "all");
  const longest = dayRanges.reduce<ClickWindowRange | undefined>(
    (acc, range) => (!acc || range.startDate < acc.startDate ? range : acc),
    undefined,
  );
  const all = ranges.find((range) => range.key === "all");

  return {
    windows: Object.fromEntries(
      ranges.map((range) => [
        range.key,
        buildClickWindow(rows, clicks, range, options),
      ]),
    ),
    daily: longest
      ? bucketClicks(
          clicks.filter((click) => inRange(click.date, longest)),
          (date) => date,
        ).map(([date, bucket]) => ({ date, ...bucket }))
      : [],
    monthly: all
      ? bucketClicks(
          clicks.filter((click) => inRange(click.date, all)),
          (date) => date.slice(0, 6),
        ).map(([month, bucket]) => ({ month, ...bucket }))
      : [],
  };
}

// ---------------------------------------------------------------------------
// Event-type stats and window ranges (computed in memory: there is no database).
// ---------------------------------------------------------------------------

function hasCategory(contentType: string): boolean {
  const value = contentType.trim().toLowerCase();
  return !!value && value !== "button" && value !== "link";
}

/**
 * Raw counts per event type split by whether the event carried a category (`content_type`
 * other than the generic `button`/`link`), plus the deduplicated click total. Same shape as
 * comparatasas.ar's `event-type-stats.json` (`legacy` = GA's automatic `click`).
 */
export function buildEventTypeStats(
  rows: readonly EventRow[],
  clicks: readonly OutboundClick[],
  providers: Pick<ProviderLookup, "resolve">,
) {
  const groups = new Map<
    string,
    {
      event_name: string;
      has_category: "con_categoria" | "sin_categoria";
      total_clicks: number;
      providers: Set<string>;
      dates: Set<string>;
    }
  >();
  for (const row of rows) {
    const flag = hasCategory(row.contentType)
      ? "con_categoria"
      : "sin_categoria";
    const eventName = reportedEventName(row.eventName);
    const key = `${eventName}\u0000${flag}`;
    const group = groups.get(key) ?? {
      event_name: eventName,
      has_category: flag,
      total_clicks: 0,
      providers: new Set<string>(),
      dates: new Set<string>(),
    };
    group.total_clicks += Number(row.clicks) || 0;
    if (row.providerUrl)
      group.providers.add(providers.resolve(row.providerUrl));
    group.dates.add(row.date);
    groups.set(key, group);
  }
  const stats = [...groups.values()]
    .map(({ providers: names, dates, ...group }) => ({
      ...group,
      unique_providers: names.size,
      days_tracked: dates.size,
    }))
    .sort((a, b) => b.total_clicks - a.total_clicks);
  const sum = (filter: (row: (typeof stats)[number]) => boolean) =>
    stats.filter(filter).reduce((acc, row) => acc + row.total_clicks, 0);

  return {
    legacy: stats.filter((row) => row.event_name === "click"),
    new_events: stats.filter((row) => EXPLICIT_EVENTS.has(row.event_name)),
    summary: {
      total_legacy: sum((row) => row.event_name === "click"),
      total_new: sum((row) => row.event_name !== "click"),
      total_events: sum(() => true),
      deduplicated_total: totalClicks(clicks),
      with_category: sum((row) => row.has_category === "con_categoria"),
      without_category: sum((row) => row.has_category === "sin_categoria"),
    },
  };
}

const WINDOW_DEFS: ReadonlyArray<{
  key: string;
  label: string;
  days?: number;
}> = [
  { key: "7d", label: "Últimos 7 días", days: 7 },
  { key: "30d", label: "Últimos 30 días", days: 30 },
  { key: "90d", label: "Últimos 90 días", days: 90 },
  { key: "all", label: "Desde el inicio" },
];

function shiftYmd(ymd: string, days: number): string {
  const date = new Date(
    Date.UTC(
      Number(ymd.slice(0, 4)),
      Number(ymd.slice(4, 6)) - 1,
      Number(ymd.slice(6, 8)),
    ),
  );
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10).replaceAll("-", "");
}

/**
 * Click windows ending on the last complete day (yesterday, UTC), like the traffic windows.
 * "all" starts on the first day with events; a previous period is set only when the data
 * covers it entirely.
 */
export function clickWindowRanges(
  rows: readonly EventRow[],
  today: Date,
): ClickWindowRange[] {
  const first = rows.reduce(
    (min, row) => (!min || row.date < min ? row.date : min),
    "",
  );
  const end = shiftYmd(
    today.toISOString().slice(0, 10).replaceAll("-", ""),
    -1,
  );
  return WINDOW_DEFS.map((window) => {
    if (!window.days) {
      return {
        key: window.key,
        label: window.label,
        startDate: first || end,
        endDate: end,
      };
    }
    const startDate = shiftYmd(end, -(window.days - 1));
    const previousEnd = shiftYmd(startDate, -1);
    const previousStart = shiftYmd(previousEnd, -(window.days - 1));
    return {
      key: window.key,
      label: window.label,
      startDate,
      endDate: end,
      previous:
        first && previousStart >= first
          ? { startDate: previousStart, endDate: previousEnd }
          : undefined,
    };
  });
}
