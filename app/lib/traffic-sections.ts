/**
 * Site sections used to aggregate GA4 `pagePath` rows in the public traffic
 * data. Shared by the generator (`scripts/traffic-report.ts`) and the
 * "Datos Abiertos" dashboard (labels and section icons).
 */

export interface TrafficSection {
  label: string;
  /** Iconify name, as used by the navigation and the currency selector. */
  icon?: string;
}

export const TRAFFIC_SECTIONS = {
  usd: { label: "Dólar", icon: "i-heroicons-currency-dollar" },
  "usd-ccl": { label: "Dólar CCL", icon: "i-heroicons-building-library" },
  usdc: { label: "USDC", icon: "i-cryptocurrency-color:usdc" },
  usdt: { label: "USDT", icon: "i-cryptocurrency-color:usdt" },
  btc: { label: "Bitcoin", icon: "i-cryptocurrency-color:btc" },
  eth: { label: "Ethereum", icon: "i-cryptocurrency-color:eth" },
  remesas: { label: "Remesas", icon: "i-heroicons-banknotes" },
  graficos: { label: "Gráficos", icon: "i-heroicons-chart-bar" },
  terminal: { label: "Terminal", icon: "i-heroicons-computer-desktop" },
  "datos-abiertos": { label: "Datos abiertos", icon: "i-lucide-chart-pie" },
  mcp: { label: "MCP / IA", icon: "i-lucide-bot" },
  sumarse: { label: "Sumarse", icon: "i-lucide-user-plus" },
  institucional: {
    label: "Acerca de, contacto, privacidad y uso de datos",
    icon: "i-lucide-info",
  },
  otras: { label: "Otras páginas" },
} as const satisfies Record<string, TrafficSection>;

export type TrafficSectionKey = keyof typeof TRAFFIC_SECTIONS;

const INSTITUTIONAL = new Set(["about", "contact", "privacy", "uso"]);

const CURRENCY_SECTIONS = new Set([
  "usd",
  "usd-ccl",
  "usdc",
  "usdt",
  "btc",
  "eth",
]);

/**
 * Pages whose second segment is the currency (`/graficos/btc`, `/terminal/usd`) are grouped by
 * tool, not by currency: they are different products.
 */
const TOOL_SECTIONS = new Set<TrafficSectionKey>(["graficos", "terminal"]);

/** `/usd/belo` → `usd`, `/` → `usd` (the home page compares the dollar); unknown → `otras`. */
export function sectionForPath(path: string): TrafficSectionKey {
  const clean = (path || "/").split(/[?#]/)[0]!.trim().toLowerCase();
  const first = clean.split("/").filter(Boolean)[0];
  if (!first) return "usd";
  if (INSTITUTIONAL.has(first)) return "institucional";
  if (first in TRAFFIC_SECTIONS && first !== "otras") {
    return first as TrafficSectionKey;
  }
  return "otras";
}

/**
 * Currency a page belongs to (`/`, `/usd/belo`, `/graficos/btc`, `/terminal/usdt`), or
 * `undefined` for pages that are not about one currency.
 */
export function currencyForPath(path: string): string | undefined {
  const clean = (path || "/").split(/[?#]/)[0]!.trim().toLowerCase();
  const segments = clean.split("/").filter(Boolean);
  if (!segments.length) return "usd";
  const [first, second] = segments;
  const candidate = TOOL_SECTIONS.has(first as TrafficSectionKey)
    ? second
    : first;
  return candidate && CURRENCY_SECTIONS.has(candidate) ? candidate : undefined;
}

export function trafficSectionLabel(key: string): string {
  return (
    (TRAFFIC_SECTIONS as Record<string, TrafficSection>)[key]?.label ?? key
  );
}

export function trafficSectionIcon(key: string): string | undefined {
  return (TRAFFIC_SECTIONS as Record<string, TrafficSection>)[key]?.icon;
}
