/**
 * Props of the "Datos Abiertos" Open Graph image (`OgImage/DatosAbiertos.takumi.vue`):
 * last-30-days KPIs and the most clicked providers, shaped from the published analytics files.
 */
import { formatYmd } from "./open-data-analytics";
import { percentChange } from "./open-data-kpi-trends";
import {
  buildProviderLogos,
  providerNameKey,
  type ProvidersFile,
} from "./open-data-icons";
import type { ClicksByWindow } from "./open-data-periods";
import type { TrafficSummary } from "./open-data-traffic";

export const OPEN_DATA_OG_PERIOD = "30d";
export const OPEN_DATA_OG_MAX_PROVIDERS = 5;

export type OpenDataOgTrend = "up" | "down" | "flat";

export interface OpenDataOgKpi {
  label: string;
  value: string;
  /** Signed change vs the previous 30 days (`+12,3 %`), or null without history. */
  delta: string | null;
  trend: OpenDataOgTrend | null;
}

export interface OpenDataOgProvider {
  name: string;
  clicks: string;
  /** Logo URL from `providers.json` (absolute, or site-relative without `siteUrl`). */
  logo: string | null;
  /** Width of the bar, relative to the top provider (0–1). */
  share: number;
}

export interface OpenDataOgProps {
  /** `13/11/2026 al 12/12/2026`, or null when no window carries dates. */
  range: string | null;
  kpis: OpenDataOgKpi[];
  providers: OpenDataOgProvider[];
}

const numberFormat = new Intl.NumberFormat("es-AR");
const deltaFormat = new Intl.NumberFormat("es-AR", {
  style: "percent",
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function buildKpi(
  label: string,
  current: number | null | undefined,
  previous: number | null | undefined,
): OpenDataOgKpi | null {
  if (!isCount(current)) return null;
  const change = percentChange(current, previous);
  if (change == null) {
    return {
      label,
      value: numberFormat.format(current),
      delta: null,
      trend: null,
    };
  }
  // Round first so "+0 %" and "flat" stay consistent with the displayed value.
  const rounded = Math.round(change * 1000) / 1000;
  return {
    label,
    value: numberFormat.format(current),
    delta: deltaFormat.format(rounded),
    trend: rounded > 0 ? "up" : rounded < 0 ? "down" : "flat",
  };
}

function absoluteLogo(
  logo: string | undefined,
  siteUrl: string,
): string | null {
  if (!logo) return null;
  if (/^https?:\/\//.test(logo)) return logo;
  // Site-relative paths resolve against the site, like `/assets/logo.png` in other OG images.
  if (logo.startsWith("/")) return `${siteUrl}${logo}`;
  return null;
}

/**
 * Builds the OG props from the analytics files; any of them may be missing. Returns null when
 * there is nothing to show, so the page can fall back to the static branded card.
 */
export function buildOpenDataOgProps(input: {
  traffic: TrafficSummary | null | undefined;
  clicks: ClicksByWindow | null | undefined;
  providers: ProvidersFile | null | undefined;
  siteUrl?: string;
}): OpenDataOgProps | null {
  const siteUrl = (input.siteUrl ?? "").replace(/\/$/, "");
  const traffic = Array.isArray(input.traffic?.windows)
    ? input.traffic.windows.find((window) => window.key === OPEN_DATA_OG_PERIOD)
    : undefined;
  const clicks = input.clicks?.windows?.[OPEN_DATA_OG_PERIOD];

  const kpis = [
    buildKpi("Sesiones", traffic?.sessions, traffic?.previous?.sessions),
    buildKpi(
      "Usuarios",
      traffic?.active_users,
      traffic?.previous?.active_users,
    ),
    buildKpi(
      "Clics salientes",
      clicks?.total_clicks,
      clicks?.previous?.total_clicks,
    ),
  ].filter((kpi): kpi is OpenDataOgKpi => kpi !== null);

  const logos = buildProviderLogos(input.providers);
  const top = (Array.isArray(clicks?.top_providers) ? clicks.top_providers : [])
    .filter(
      (row) =>
        row.provider && isCount(row.total_clicks) && row.total_clicks > 0,
    )
    .sort((a, b) => b.total_clicks - a.total_clicks)
    .slice(0, OPEN_DATA_OG_MAX_PROVIDERS);
  const max = top[0]?.total_clicks ?? 0;
  const providers = top.map((row) => ({
    name: row.provider,
    clicks: numberFormat.format(row.total_clicks),
    logo: absoluteLogo(logos.get(providerNameKey(row.provider)), siteUrl),
    share: max > 0 ? Math.round((row.total_clicks / max) * 1000) / 1000 : 0,
  }));

  if (kpis.length === 0 && providers.length === 0) return null;

  const window = traffic ?? clicks;
  const range =
    window?.start_date && window?.end_date
      ? `${formatYmd(window.start_date)} al ${formatYmd(window.end_date)}`
      : null;

  return { range, kpis, providers };
}
