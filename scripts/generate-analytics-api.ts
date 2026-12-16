/**
 * Generates the public analytics JSON ("Datos Abiertos") in `public/api/analytics/`.
 *
 * Everything is queried from the GA4 Data API (no database): outbound-click events for the
 * whole history, daily/monthly traffic and the rolling windows. Run daily by
 * `.github/workflows/sync-analytics.yml`.
 *
 *   GA_PROPERTY_ID=… [GA_LEGACY_PROPERTY_IDS=…] GOOGLE_APPLICATION_CREDENTIALS_JSON='{…}' \
 *     pnpm generate-analytics-api
 *
 * With `GA_LEGACY_PROPERTY_IDS`, every report merges the older GA4 properties
 * (`runReportRows` in `scripts/analytics-ga.ts`).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  buildClicksByCategory,
  buildClicksByDate,
  buildClicksByProvider,
  buildClicksBySection,
  buildClickWindows,
  buildDailyTrend,
  buildDailyTrendByCategory,
  buildDailyTrendBySection,
  buildEventTypeStats,
  buildEventTypeTotals,
  buildProviderComparison,
  buildProviderTrend,
  buildTopProviders,
  buildTopProvidersByCategory,
  buildTopProvidersBySection,
  clickWindowRanges,
  dedupeOutboundClicks,
  totalClicks,
  type EventRow,
  type OutboundClick,
} from "./analytics-clicks";
import {
  dailyRefreshRange,
  mergeDailyRows,
  parseDailyStore,
  serializeDailyStore,
  type DailyRow,
  type DailyStoreMeta,
} from "./analytics-daily-store";
import {
  CLICK_COLUMNS,
  CLICKS_DATASET,
  clickEventRows,
  EVENT_COLUMNS,
  EVENTS_DATASET,
  fetchClickDaily,
  fetchEventDaily,
  type DateRange,
} from "./analytics-daily";
import {
  assertGaEnv,
  createAnalyticsClient,
  gaProperty,
  gaSources,
  type ReportClient,
} from "./analytics-ga";
import { compactDate, type DateWindow } from "./traffic-report";
import {
  catalogEntriesFromPublished,
  createProviderDirectory,
  fetchLiveCatalog,
  remesasCatalogEntries,
  type ProviderDirectory,
} from "./analytics-providers";
import {
  createDimensionProbe,
  fetchInteractionWindow,
  interactionDimensions,
  INTERACTION_BREAKDOWNS,
  type EventStore,
} from "./analytics-interactions";
import { INTERACTION_EVENT_NAMES } from "../app/lib/analytics-events";
import {
  ALERTS_API_BREAKDOWNS,
  ALERTS_API_EVENT_NAMES,
  ALERTS_API_PARAMS,
  fetchAlertsDaily,
  fetchAlertsTotals,
  fetchAlertsWindow,
} from "./analytics-alerts";
import {
  buildHours,
  buildLandingPages,
  buildSections,
  buildTopPages,
  fetchBreakdown,
  fetchDailyTraffic,
  fetchMonthlyTraffic,
  fetchPages,
  fetchRegions,
  fetchTrafficWindows,
  GA4_EARLIEST_DATE,
  previousTrafficWindows,
  toDailyJson,
  toMonthlyJson,
  trafficWindows,
  windowedPayload,
  ymdToIsoDate,
} from "./traffic-report";

const OUTPUT_DIR = join(process.cwd(), "public", "api", "analytics");

async function writeJson(filename: string, data: unknown) {
  const filepath = join(OUTPUT_DIR, filename);
  await writeFile(filepath, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`Generated: ${filepath}`);
}

async function readPublished(filename: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(join(OUTPUT_DIR, filename), "utf8"));
  } catch {
    return null;
  }
}

const DAILY_DIR = "daily";

/**
 * Refreshes one daily store (`daily/<dataset>.json`): the published rows are read back, the
 * recent overlap window (or the whole history on the first run) is fetched from GA and replaces
 * those dates, older dates stay as published. See `scripts/analytics-daily-store.ts`.
 */
async function refreshDailyStore<C extends string>(
  meta: DailyStoreMeta,
  columns: readonly C[],
  endDate: string,
  fetch: (range: DateRange) => Promise<DailyRow<C>[]>,
): Promise<DailyRow<C>[]> {
  const file = `${DAILY_DIR}/${meta.dataset}.json`;
  const stored = parseDailyStore(await readPublished(file), columns);
  const range = dailyRefreshRange(stored, endDate, GA4_EARLIEST_DATE);
  const fetched = await fetch(range);
  const rows = mergeDailyRows(stored, fetched, columns);
  console.log(
    `${file}: ${range.bootstrap ? "bootstrap" : "refresh"} ${range.startDate}..${range.endDate}, ${stored.length} stored + ${fetched.length} fetched → ${rows.length} rows`,
  );
  await mkdir(join(OUTPUT_DIR, DAILY_DIR), { recursive: true });
  await writeFile(
    join(OUTPUT_DIR, file),
    serializeDailyStore(meta, columns, rows),
  );
  console.log(`Generated: ${join(OUTPUT_DIR, file)}`);
  return rows;
}

/** Outbound-click events since the first day, from the daily store (`daily/clicks.json`). */
async function loadEventRows(
  client: ReportClient,
  property: string,
  endDate: string,
): Promise<EventRow[]> {
  const probe = createDimensionProbe();
  const rows = await refreshDailyStore(
    CLICKS_DATASET,
    CLICK_COLUMNS,
    endDate,
    (range) => fetchClickDaily(client, property, range, probe),
  );
  if (Object.values(probe.status()).some((registered) => !registered))
    console.warn(
      "Custom dimensions section/content_type are not registered in GA4; using pagePath only.",
    );
  return clickEventRows(rows);
}

/** Interaction, push and API events from the daily store (`daily/events.json`). */
async function loadEventStore(
  client: ReportClient,
  property: string,
  endDate: string,
): Promise<EventStore> {
  const probe = createDimensionProbe();
  const rows = await refreshDailyStore(
    EVENTS_DATASET,
    EVENT_COLUMNS,
    endDate,
    (range) =>
      fetchEventDaily(
        client,
        property,
        range,
        [...INTERACTION_EVENT_NAMES, ...ALERTS_API_EVENT_NAMES],
        [...INTERACTION_BREAKDOWNS, ...ALERTS_API_BREAKDOWNS],
        probe,
      ),
  );
  return { rows, status: probe.status() };
}

async function loadProviderDirectory(): Promise<ProviderDirectory> {
  const live = await fetchLiveCatalog();
  const previous = catalogEntriesFromPublished(
    await readPublished("providers.json"),
  );
  // Live catalogs first (current names and logos), then remesas, then the published fallback.
  return createProviderDirectory([
    ...live,
    ...remesasCatalogEntries(),
    ...previous,
  ]);
}

function generateSummary(rows: EventRow[], clicks: OutboundClick[]) {
  const dates = [...new Set(rows.map((row) => row.date))].sort();
  const byEventType = buildEventTypeTotals(rows);
  return {
    total_records: rows.length,
    // Outbound clicks deduplicated per day and provider (see scripts/analytics-clicks.ts).
    total_clicks: totalClicks(clicks),
    // Raw sum of all events; `click` overlaps provider_click (sponsor clicks included).
    total_events: byEventType.reduce((sum, row) => sum + row.total_clicks, 0),
    unique_providers: new Set(
      clicks.map((click) => click.provider).filter(Boolean),
    ).size,
    days_tracked: dates.length,
    first_date: dates[0] ?? null,
    last_date: dates.at(-1) ?? null,
    by_event_type: byEventType,
    top_providers: buildTopProviders(clicks, 5),
    generated_at: new Date().toISOString(),
  };
}

async function generateTraffic(
  client: ReportClient,
  property: string,
  today: Date,
) {
  const end = trafficWindows(today)[0]!.endDate;
  const daily = await fetchDailyTraffic(
    client,
    property,
    GA4_EARLIEST_DATE,
    end,
  );
  const firstDay = daily.find((row) => row.sessions > 0)?.date;
  const earliest = ymdToIsoDate(firstDay);
  const monthly = await fetchMonthlyTraffic(
    client,
    property,
    earliest ?? GA4_EARLIEST_DATE,
    end,
  );
  await writeJson(
    "traffic-daily.json",
    toDailyJson(daily.filter((row) => !firstDay || row.date >= firstDay)),
  );
  await writeJson("traffic-monthly.json", toMonthlyJson(monthly));

  const windows = trafficWindows(today, earliest);
  const summary = await fetchTrafficWindows(client, property, windows);
  const previousWindows = previousTrafficWindows(windows, earliest);
  const previous = previousWindows.length
    ? await fetchTrafficWindows(client, property, previousWindows)
    : [];
  await writeJson("traffic-summary.json", {
    windows: summary.map((window) => ({
      ...window,
      previous: previous.find((item) => item.key === window.key) ?? null,
    })),
    sources: gaSources(property, client.legacyProperties),
    generated_at: new Date().toISOString(),
  });

  const sections = [];
  const pages = [];
  const devices = [];
  const channels = [];
  const geo = [];
  const newReturning = [];
  const landingPages = [];
  const hours = [];
  const os = [];
  for (const window of windows) {
    const pageRows = await fetchPages(client, property, window);
    sections.push({ window, payload: { sections: buildSections(pageRows) } });
    pages.push({ window, payload: { pages: buildTopPages(pageRows) } });
    devices.push({
      window,
      payload: {
        rows: await fetchBreakdown(client, property, "deviceCategory", window),
      },
    });
    channels.push({
      window,
      payload: {
        rows: await fetchBreakdown(
          client,
          property,
          "sessionDefaultChannelGroup",
          window,
        ),
      },
    });
    geo.push({
      window,
      payload: {
        countries: await fetchBreakdown(
          client,
          property,
          "countryId",
          window,
          30,
        ),
        regions: await fetchRegions(client, property, window, 30),
      },
    });
    newReturning.push({
      window,
      payload: {
        rows: await fetchBreakdown(client, property, "newVsReturning", window),
      },
    });
    landingPages.push({
      window,
      payload: {
        pages: buildLandingPages(
          await fetchBreakdown(client, property, "landingPage", window, 100),
          20,
        ),
      },
    });
    hours.push({
      window,
      payload: {
        hours: buildHours(
          await fetchBreakdown(client, property, "hour", window, 24),
        ),
      },
    });
    os.push({
      window,
      payload: {
        rows: await fetchBreakdown(
          client,
          property,
          "operatingSystem",
          window,
          20,
        ),
      },
    });
  }
  await writeJson("traffic-sections.json", windowedPayload(sections));
  await writeJson("traffic-pages.json", windowedPayload(pages));
  await writeJson("traffic-devices.json", windowedPayload(devices));
  await writeJson("traffic-channels.json", windowedPayload(channels));
  await writeJson("traffic-geo.json", windowedPayload(geo));
  await writeJson("traffic-new-returning.json", windowedPayload(newReturning));
  await writeJson("traffic-landing-pages.json", windowedPayload(landingPages));
  await writeJson("traffic-hours.json", windowedPayload(hours));
  await writeJson("traffic-os.json", windowedPayload(os));

  const events = await loadEventStore(client, property, end);
  await generateInteractions(client, property, windows, events);
  await generateAlertsApi(client, property, windows, previousWindows, events);
}

/**
 * `interactions.json`: per-window counts of the interaction events, with breakdowns by
 * parameter once the parameters are registered as custom dimensions.
 */
async function generateInteractions(
  client: ReportClient,
  property: string,
  windows: DateWindow[],
  events: EventStore,
) {
  const entries = [];
  for (const window of windows) {
    entries.push({
      window,
      payload: await fetchInteractionWindow(client, property, window, events),
    });
  }
  const dimensions = interactionDimensions(events.status);
  const missing = Object.entries(dimensions)
    .filter(([, registered]) => !registered)
    .map(([param]) => param);
  if (missing.length) {
    console.warn(
      `Interaction parameters not registered as GA4 custom dimensions: ${missing.join(", ")}; publishing counts only.`,
    );
  }
  await writeJson("interactions.json", {
    ...windowedPayload(entries),
    dimensions,
    generated_at: new Date().toISOString(),
  });
}

/**
 * `alerts-api.json`: Top 3 push deliveries, push-attributed sessions and CLI/MCP API requests
 * per window (with the previous period's totals), plus a daily series for sparklines.
 */
async function generateAlertsApi(
  client: ReportClient,
  property: string,
  windows: DateWindow[],
  previousWindows: DateWindow[],
  events: EventStore,
) {
  const entries = [];
  for (const window of windows) {
    const previous = previousWindows.find((item) => item.key === window.key);
    entries.push({
      window,
      payload: {
        ...(await fetchAlertsWindow(client, property, window, events)),
        previous: previous
          ? {
              start_date: compactDate(previous.startDate),
              end_date: compactDate(previous.endDate),
              ...(await fetchAlertsTotals(client, property, previous, events)),
            }
          : null,
      },
    });
  }
  const all = windows.find((window) => window.key === "all") ?? windows[0]!;
  const daily = await fetchAlertsDaily(client, property, all, events);
  const dimensions = Object.fromEntries(
    ALERTS_API_PARAMS.map((param) => [param, events.status[param] ?? false]),
  );
  const missing = ALERTS_API_PARAMS.filter((param) => !dimensions[param]);
  if (missing.length) {
    console.warn(
      `Alerts/API parameters not registered as GA4 custom dimensions: ${missing.join(", ")}; publishing totals only.`,
    );
  }
  await writeJson("alerts-api.json", {
    ...windowedPayload(entries),
    daily,
    dimensions,
    generated_at: new Date().toISOString(),
  });
}

async function main() {
  assertGaEnv();
  const property = gaProperty();
  const client = await createAnalyticsClient();
  if (client.legacyProperties?.length)
    console.log(
      `Merging GA4 properties: ${[property, ...client.legacyProperties].join(", ")}`,
    );
  const today = new Date();
  await mkdir(OUTPUT_DIR, { recursive: true });

  const directory = await loadProviderDirectory();
  const end = trafficWindows(today)[0]!.endDate;
  const rows = await loadEventRows(client, property, end);
  const clicks = dedupeOutboundClicks(rows, directory);
  console.log(
    `Loaded ${rows.length} event rows → ${clicks.length} click slices`,
  );

  const endpoints: Array<{ name: string; fn: () => unknown }> = [
    { name: "summary.json", fn: () => generateSummary(rows, clicks) },
    {
      name: "clicks-by-provider.json",
      fn: () => buildClicksByProvider(clicks),
    },
    { name: "clicks-by-date.json", fn: () => buildClicksByDate(clicks) },
    { name: "clicks-by-event-type.json", fn: () => buildEventTypeTotals(rows) },
    { name: "top-providers.json", fn: () => buildTopProviders(clicks, 10) },
    { name: "daily-trend.json", fn: () => buildDailyTrend(clicks) },
    { name: "provider-trend.json", fn: () => buildProviderTrend(clicks) },
    {
      name: "provider-comparison.json",
      fn: () => buildProviderComparison(clicks),
    },
    {
      name: "clicks-by-category.json",
      fn: () => buildClicksByCategory(clicks),
    },
    {
      name: "top-providers-by-category.json",
      fn: () => buildTopProvidersByCategory(clicks),
    },
    {
      name: "event-type-stats.json",
      fn: () => buildEventTypeStats(rows, clicks, directory),
    },
    {
      name: "daily-trend-by-category.json",
      fn: () => buildDailyTrendByCategory(clicks),
    },
    { name: "clicks-by-section.json", fn: () => buildClicksBySection(clicks) },
    {
      name: "daily-trend-by-section.json",
      fn: () => buildDailyTrendBySection(clicks),
    },
    {
      name: "top-providers-by-section.json",
      fn: () => buildTopProvidersBySection(clicks),
    },
    {
      name: "clicks-by-window.json",
      fn: () => ({
        ...buildClickWindows(rows, clicks, clickWindowRanges(rows, today)),
        generated_at: new Date().toISOString(),
      }),
    },
    {
      name: "providers.json",
      fn: () => ({
        providers: directory.entries(),
        generated_at: new Date().toISOString(),
      }),
    },
  ];
  for (const endpoint of endpoints)
    await writeJson(endpoint.name, endpoint.fn());

  await generateTraffic(client, property, today);
  console.log("All analytics endpoints generated");
}

main().catch((error) => {
  console.error(
    "Failed to generate analytics:",
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
});
