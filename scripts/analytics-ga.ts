/**
 * GA4 Data API access for the public analytics generator
 * (`scripts/generate-analytics-api.ts`).
 *
 * ComparaDólar has no database: every report is an aggregated GA4 query. Aggregated reports
 * are not limited by GA's data-retention setting (that only applies to explorations), so the
 * full history since the property's first day is always available.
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
}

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
      "In GitHub Actions, set them as repository secrets.",
    ].join("\n"),
  );
}

export function gaProperty(env: Env = process.env): string {
  assertGaEnv(env);
  return `properties/${env.GA_PROPERTY_ID!.trim()}`;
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
  const { BetaAnalyticsDataClient } = await import("@google-analytics/data");
  return new BetaAnalyticsDataClient({ credentials });
}

/**
 * Hostnames of the production site. Preview deploys and local builds that loaded the tag are
 * left out of every report.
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
 */
export async function runReportRows(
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
