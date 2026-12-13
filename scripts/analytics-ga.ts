/**
 * GA4 Data API access for the public analytics generator
 * (`scripts/generate-analytics-api.ts`).
 *
 * ComparaDólar has no database: every report is an aggregated GA4 query. Aggregated reports
 * are not limited by GA's data-retention setting (that only applies to explorations), so the
 * full history since the property's first day is always available.
 *
 * The site moved to a new GA4 property on 2026-08-14 (`GA_PROPERTY_CUTOVER_DATE`). The older
 * properties are listed in `GA_LEGACY_PROPERTY_IDS`: every report then runs on each property
 * and the rows are merged by dimension values (`mergeReportRows`). Sessions never span
 * properties, so additive metrics are summed and ratios are recomputed from the sums.
 */
import type { BetaAnalyticsDataClient } from "@google-analytics/data";

export const REQUIRED_GA_ENV = [
  "GA_PROPERTY_ID",
  "GOOGLE_APPLICATION_CREDENTIALS_JSON",
] as const;

type Env = Record<string, string | undefined>;

export type ReportRequest = Parameters<BetaAnalyticsDataClient["runReport"]>[0];

/** Minimal client surface, so tests can pass a mock. */
export interface ReportClient {
  runReport(request: ReportRequest): Promise<unknown>;
  /**
   * Older properties (`properties/N`) queried next to `request.property`, with their rows
   * merged into every report. Absent or empty: single-property behavior.
   */
  legacyProperties?: readonly string[];
}

/** First day of the current property; the legacy ones hold everything before it. */
export const GA_PROPERTY_CUTOVER_DATE = "2026-08-14";

export interface ReportRow {
  dimensionValues?: Array<{ value?: string | null }> | null;
  metricValues?: Array<{ value?: string | null }> | null;
}

/** Names of the required GA variables that are missing or blank. */
export function missingGaEnv(env: Env = process.env): string[] {
  return REQUIRED_GA_ENV.filter((key) => !env[key]?.trim());
}

/** Throws a message that says exactly what to configure. */
export function assertGaEnv(env: Env = process.env): void {
  const missing = missingGaEnv(env);
  if (!missing.length) return;
  throw new Error(
    [
      `Missing environment variable${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`,
      "The analytics generator queries the GA4 Data API directly and needs:",
      "  GA_PROPERTY_ID                       numeric GA4 property ID (Admin > Property details)",
      "  GOOGLE_APPLICATION_CREDENTIALS_JSON  service-account key JSON with Viewer access to the property",
      "Optional: GA_LEGACY_PROPERTY_IDS  comma-separated older property IDs merged into every report",
      "In GitHub Actions, set them as repository secrets.",
    ].join("\n"),
  );
}

export function gaProperty(env: Env = process.env): string {
  assertGaEnv(env);
  return `properties/${env.GA_PROPERTY_ID!.trim()}`;
}

/** `GA_LEGACY_PROPERTY_IDS` (`485651882, 123`) → `properties/…`, without the main property. */
export function gaLegacyProperties(env: Env = process.env): string[] {
  const main = env.GA_PROPERTY_ID?.trim();
  const ids = (env.GA_LEGACY_PROPERTY_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id && id !== main);
  for (const id of ids) {
    if (!/^\d+$/.test(id))
      throw new Error(
        `GA_LEGACY_PROPERTY_IDS must list numeric GA4 property IDs, got "${id}".`,
      );
  }
  return [...new Set(ids)].map((id) => `properties/${id}`);
}

function parseCredentials(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new Error(
      "GOOGLE_APPLICATION_CREDENTIALS_JSON is not valid JSON: paste the whole service-account key file.",
    );
  }
}

/** Real client; the library is imported lazily so unit tests never load gRPC. */
export async function createAnalyticsClient(
  env: Env = process.env,
): Promise<ReportClient> {
  assertGaEnv(env);
  const credentials = parseCredentials(
    env.GOOGLE_APPLICATION_CREDENTIALS_JSON!,
  );
  const legacyProperties = gaLegacyProperties(env);
  const { BetaAnalyticsDataClient } = await import("@google-analytics/data");
  const client = new BetaAnalyticsDataClient({ credentials });
  return {
    runReport: (request) =>
      withTransientRetry(() =>
        client.runReport(request, { timeout: GA_REQUEST_TIMEOUT_MS }),
      ),
    legacyProperties,
  };
}

/** Full-history reports on the legacy property can exceed gRPC's default 60 s deadline. */
export const GA_REQUEST_TIMEOUT_MS = 180_000;

/** gRPC codes worth retrying: DEADLINE_EXCEEDED, RESOURCE_EXHAUSTED, UNAVAILABLE. */
const TRANSIENT_GRPC_CODES = new Set([4, 8, 14]);

export function isTransientGaError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "number" && TRANSIENT_GRPC_CODES.has(code);
}

/** Runs `call`, retrying transient GA errors with a linear backoff. */
export async function withTransientRetry<T>(
  call: () => Promise<T>,
  { attempts = 3, delayMs = 5_000 } = {},
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await call();
    } catch (error) {
      if (attempt >= attempts || !isTransientGaError(error)) throw error;
      console.warn(
        `GA request failed (${(error as Error).message}); retry ${attempt}/${attempts - 1}.`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
    }
  }
}

/**
 * Hostnames of the production site. Preview deploys and local builds that loaded the tag are
 * left out of every report. The legacy property saw the same two production hosts (plus
 * `*.pages.dev`, `*.vercel.app`, `localhost`, v0 previews and translate proxies, all
 * excluded), so one list serves every property.
 */
export const PRODUCTION_HOSTNAMES = ["comparadolar.ar", "www.comparadolar.ar"];

type DimensionFilter = NonNullable<
  NonNullable<ReportRequest>["dimensionFilter"]
>;

export const PRODUCTION_HOST_FILTER: DimensionFilter = {
  filter: {
    fieldName: "hostName",
    inListFilter: { values: PRODUCTION_HOSTNAMES },
  },
};

/** The request restricted to production hostnames, AND-ed with its own dimension filter. */
export function withProductionHosts(request: ReportRequest): ReportRequest {
  const own = request?.dimensionFilter;
  return {
    ...request,
    dimensionFilter: own
      ? { andGroup: { expressions: [own, PRODUCTION_HOST_FILTER] } }
      : PRODUCTION_HOST_FILTER,
  };
}

/** GA4 allows up to 250k rows per request; 100k keeps responses reasonable. */
export const PAGE_SIZE = 100_000;

/**
 * All rows of a report, following `offset` pages until `rowCount` is reached. Requests that set
 * their own `limit` are sent once (they ask for a top-N). Every request is restricted to
 * production hostnames (`withProductionHosts`).
 *
 * With `client.legacyProperties`, the report runs on every property and the rows are merged
 * (`mergeReportRows`). Top-N requests are then fetched whole and the limit is applied after the
 * merge, so a value just outside one property's top-N still gets its full total.
 */
export async function runReportRows(
  client: ReportClient,
  request: ReportRequest,
): Promise<ReportRow[]> {
  const legacy = client.legacyProperties ?? [];
  const main = request?.property;
  if (!legacy.length || !main) return runPropertyReportRows(client, request);
  return runMergedReportRows(client, request, [main, ...legacy]);
}

/**
 * One property: all rows of a report, following `offset` pages until `rowCount` is reached. Requests that set
 * their own `limit` are sent once (they ask for a top-N). Every request is restricted to
 * production hostnames (`withProductionHosts`).
 */
async function runPropertyReportRows(
  client: ReportClient,
  baseRequest: ReportRequest,
): Promise<ReportRow[]> {
  const request = withProductionHosts(baseRequest);
  if (request?.limit != null) {
    const response = (await client.runReport(request)) as [
      { rows?: ReportRow[] | null },
    ];
    return response?.[0]?.rows ?? [];
  }

  const rows: ReportRow[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const response = (await client.runReport({
      ...request,
      limit: PAGE_SIZE,
      offset,
    })) as [{ rows?: ReportRow[] | null; rowCount?: number | null }];
    const page = response?.[0]?.rows ?? [];
    rows.push(...page);
    const total = Number(response?.[0]?.rowCount ?? 0);
    if (page.length < PAGE_SIZE || rows.length >= total) break;
  }
  return rows;
}

/**
 * GA rejected a dimension: custom dimensions (`customEvent:…`) are only valid once registered
 * in the property.
 */
export function isInvalidDimensionError(error: unknown): boolean {
  // gRPC INVALID_ARGUMENT (code 3) sometimes arrives with an empty message.
  if ((error as { code?: number } | null)?.code === 3) return true;
  const message = error instanceof Error ? error.message : String(error);
  return /customEvent|not a valid dimension|Did you mean/i.test(message);
}

/** GA reports `(not set)` for missing dimension values. */
export function dimensionValue(row: ReportRow, index: number): string {
  const value = row.dimensionValues?.[index]?.value ?? "";
  return value === "(not set)" ? "" : value;
}

export function metricNumber(row: ReportRow, index: number): number {
  const parsed = Number(row.metricValues?.[index]?.value);
  return Number.isFinite(parsed) ? parsed : 0;
}

// ---------------------------------------------------------------------------
// Several properties
// ---------------------------------------------------------------------------

/**
 * Ratio metrics and the additive metric they are averaged over. Merged values are recomputed as
 * Σ(ratio × weight) / Σ weight, i.e. from the summed components (total duration ÷ sessions,
 * engaged sessions ÷ sessions, …), never as a plain average of the per-property ratios.
 */
export const RATIO_METRIC_WEIGHTS: Readonly<Record<string, string>> = {
  averageSessionDuration: "sessions",
  engagementRate: "sessions",
  bounceRate: "sessions",
  screenPageViewsPerSession: "sessions",
  eventsPerSession: "sessions",
};

/**
 * Rows of several properties merged by their dimension values. Metrics are summed, except the
 * ratios of `RATIO_METRIC_WEIGHTS`, recomputed from the summed weights (the weight metric must be
 * in the same request). User counts are summed too: GA cannot deduplicate people across
 * properties, so someone active on both in the same period counts twice.
 */
export function mergeReportRows(
  metricNames: readonly string[],
  rowSets: ReadonlyArray<readonly ReportRow[]>,
): ReportRow[] {
  const ratios = metricNames.map((name) => {
    const weight = RATIO_METRIC_WEIGHTS[name];
    if (!weight) return -1;
    const index = metricNames.indexOf(weight);
    if (index < 0)
      throw new Error(
        `Cannot merge ${name} across GA properties without ${weight} in the same request.`,
      );
    return index;
  });
  const merged = new Map<
    string,
    { dimensions: string[]; sums: number[]; weighted: number[] }
  >();
  for (const rows of rowSets) {
    for (const row of rows) {
      const dimensions = (row.dimensionValues ?? []).map(
        (item) => item?.value ?? "",
      );
      const key = JSON.stringify(dimensions);
      let entry = merged.get(key);
      if (!entry) {
        entry = {
          dimensions,
          sums: metricNames.map(() => 0),
          weighted: metricNames.map(() => 0),
        };
        merged.set(key, entry);
      }
      metricNames.forEach((_, index) => {
        const value = metricNumber(row, index);
        const weightIndex = ratios[index]!;
        if (weightIndex < 0) entry.sums[index]! += value;
        else entry.weighted[index]! += value * metricNumber(row, weightIndex);
      });
    }
  }
  return [...merged.values()].map((entry) => ({
    dimensionValues: entry.dimensions.map((value) => ({ value })),
    metricValues: metricNames.map((_, index) => {
      const weightIndex = ratios[index]!;
      if (weightIndex < 0) return { value: String(entry.sums[index]) };
      const weight = entry.sums[weightIndex]!;
      return {
        value: String(weight > 0 ? entry.weighted[index]! / weight : 0),
      };
    }),
  }));
}

type OrderBy = NonNullable<NonNullable<ReportRequest>["orderBys"]>[number];

/** The request's `orderBys` applied to merged rows (metric or dimension, asc/desc). */
export function sortReportRows(
  rows: ReportRow[],
  orderBys: readonly OrderBy[] | null | undefined,
  metricNames: readonly string[],
  dimensionNames: readonly string[],
): ReportRow[] {
  if (!orderBys?.length) return rows;
  const comparators = orderBys.map((order) => {
    const sign = order.desc ? -1 : 1;
    const metric = order.metric?.metricName;
    if (metric) {
      const index = metricNames.indexOf(metric);
      return (a: ReportRow, b: ReportRow) =>
        sign * (metricNumber(a, index) - metricNumber(b, index));
    }
    const index = dimensionNames.indexOf(order.dimension?.dimensionName ?? "");
    return (a: ReportRow, b: ReportRow) =>
      sign *
      String(a.dimensionValues?.[index]?.value ?? "").localeCompare(
        String(b.dimensionValues?.[index]?.value ?? ""),
      );
  });
  return [...rows].sort((a, b) => {
    for (const compare of comparators) {
      const result = compare(a, b);
      if (result) return result;
    }
    return 0;
  });
}

/**
 * Which GA4 properties a run merged, for the `sources` field of `traffic-summary.json`.
 */
export function gaSources(property: string, legacy: readonly string[] = []) {
  const id = (name: string) => name.replace(/^properties\//, "");
  return {
    properties: [
      { id: id(property), role: "current", since: GA_PROPERTY_CUTOVER_DATE },
      ...legacy.map((name) => ({
        id: id(name),
        role: "legacy",
        until: GA_PROPERTY_CUTOVER_DATE,
      })),
    ],
    cutover_date: legacy.length ? GA_PROPERTY_CUTOVER_DATE : null,
    notes: legacy.length
      ? [
          `El sitio cambió de propiedad de Google Analytics el ${GA_PROPERTY_CUTOVER_DATE}; los datos anteriores vienen de la propiedad anterior.`,
          "Sesiones, vistas, eventos y clics se suman entre propiedades: una sesión nunca está en las dos.",
          "Los usuarios se suman por propiedad en cada período: quien usó el sitio en ambas propiedades dentro del mismo período (agosto de 2026 o «Desde el inicio») se cuenta dos veces.",
        ]
      : [],
  };
}

/** Property + custom dimensions it rejected, so each combination is only tried once per run. */
const rejectedCustom = new WeakMap<ReportClient, Set<string>>();

function isCustomDimension(name: string | null | undefined): boolean {
  return Boolean(name?.startsWith("customEvent:"));
}

/**
 * Report run on every property, rows merged. A property that rejects the request's custom
 * dimensions (not registered there) still contributes its totals: the report is re-run on it
 * without those dimensions and their values are left as `(not set)`, the same value GA gives
 * events without the parameter. Only when every property rejects them is the error rethrown,
 * so the dimension probes still learn that the parameter is unavailable.
 */
async function runMergedReportRows(
  client: ReportClient,
  request: NonNullable<ReportRequest>,
  properties: readonly string[],
): Promise<ReportRow[]> {
  const { limit, offset: _offset, ...base } = request;
  const dimensions = (base.dimensions ?? []).map((item) => item.name ?? "");
  const metrics = (base.metrics ?? []).map((item) => item.name ?? "");
  const hasCustom = dimensions.some(isCustomDimension);

  const customKey = dimensions.filter(isCustomDimension).sort().join(",");
  let known = rejectedCustom.get(client);
  if (!known) rejectedCustom.set(client, (known = new Set()));

  const rowSets: ReportRow[][] = [];
  const rejected: string[] = [];
  let rejection: unknown;
  for (const property of properties) {
    if (hasCustom && known.has(`${property}|${customKey}`)) {
      rejected.push(property);
      continue;
    }
    try {
      rowSets.push(await runPropertyReportRows(client, { ...base, property }));
    } catch (error) {
      if (!hasCustom || !isInvalidDimensionError(error)) throw error;
      rejected.push(property);
      known.add(`${property}|${customKey}`);
      rejection = error;
    }
  }
  if (!rowSets.length)
    throw (
      rejection ??
      Object.assign(
        new Error(`Custom dimensions not registered: ${customKey}`),
        {
          code: 3,
        },
      )
    );

  const standard = (base.dimensions ?? []).filter(
    (item) => !isCustomDimension(item.name),
  );
  const filterUsesCustom = JSON.stringify(
    base.dimensionFilter ?? null,
  ).includes("customEvent:");
  const orderUsesCustom = (base.orderBys ?? []).some((order) =>
    isCustomDimension(order.dimension?.dimensionName),
  );
  for (const property of rejected) {
    // A filter on an unregistered parameter matches nothing there.
    if (filterUsesCustom) continue;
    const rows = await runPropertyReportRows(client, {
      ...base,
      property,
      dimensions: standard,
      orderBys: orderUsesCustom ? undefined : base.orderBys,
    });
    rowSets.push(
      rows.map((row) => {
        let next = 0;
        return {
          ...row,
          dimensionValues: dimensions.map((name) =>
            isCustomDimension(name)
              ? { value: "(not set)" }
              : (row.dimensionValues?.[next++] ?? { value: "" }),
          ),
        };
      }),
    );
  }

  const merged = sortReportRows(
    mergeReportRows(metrics, rowSets),
    base.orderBys,
    metrics,
    dimensions,
  );
  return limit != null ? merged.slice(0, Number(limit)) : merged;
}
