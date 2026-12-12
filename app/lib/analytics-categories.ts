/**
 * Canonical click categories, shared by the tracking calls in the app
 * (`content_type` of `provider_click`) and the public analytics generator
 * (`scripts/analytics-categories.ts`), so both use the same labels.
 */
import { TRAFFIC_SECTIONS } from "./traffic-sections";

export const ANALYTICS_CATEGORY = {
  usd: "Dólar",
  usdCcl: "Dólar CCL",
  usdc: "USDC",
  usdt: "USDT",
  btc: "Bitcoin",
  eth: "Ethereum",
  remesas: "Remesas",
  paginaAmiga: "Página Amiga",
  sponsors: "Sponsors y recursos externos",
  otrosEnlaces: "Otros enlaces",
  sinClasificar: "Sin clasificar (histórico)",
} as const;

export type AnalyticsCategory =
  (typeof ANALYTICS_CATEGORY)[keyof typeof ANALYTICS_CATEGORY];

/** Route currency (`/usd-ccl/...`) → category of the providers listed there. */
export const CURRENCY_CATEGORY: Readonly<Record<string, AnalyticsCategory>> = {
  usd: ANALYTICS_CATEGORY.usd,
  "usd-ccl": ANALYTICS_CATEGORY.usdCcl,
  usdc: ANALYTICS_CATEGORY.usdc,
  usdt: ANALYTICS_CATEGORY.usdt,
  btc: ANALYTICS_CATEGORY.btc,
  eth: ANALYTICS_CATEGORY.eth,
};

export function analyticsCategoryForCurrency(
  currency: string | null | undefined,
): AnalyticsCategory | undefined {
  return currency ? CURRENCY_CATEGORY[currency.toLowerCase()] : undefined;
}

/**
 * Site sections that group the categories above, matching the currency selector plus
 * non-product buckets.
 */
export const ANALYTICS_SECTIONS = {
  dolar: { label: "Dólar", icon: TRAFFIC_SECTIONS.usd.icon },
  cripto: { label: "Cripto y stablecoins", icon: TRAFFIC_SECTIONS.btc.icon },
  remesas: {
    label: TRAFFIC_SECTIONS.remesas.label,
    icon: TRAFFIC_SECTIONS.remesas.icon,
  },
  "paginas-amigas": { label: "Páginas amigas", icon: "i-lucide-globe" },
  sponsors: { label: ANALYTICS_CATEGORY.sponsors, icon: "i-lucide-megaphone" },
  "otros-enlaces": {
    label: ANALYTICS_CATEGORY.otrosEnlaces,
    icon: "i-lucide-link",
  },
  "sin-clasificar": {
    label: ANALYTICS_CATEGORY.sinClasificar,
    icon: "i-lucide-circle-help",
  },
} as const satisfies Record<string, { label: string; icon?: string }>;

export type AnalyticsSectionKey = keyof typeof ANALYTICS_SECTIONS;

/** Category → section, by the page where each provider list lives. */
export const CATEGORY_SECTION: Readonly<
  Record<AnalyticsCategory, AnalyticsSectionKey>
> = {
  [ANALYTICS_CATEGORY.usd]: "dolar",
  [ANALYTICS_CATEGORY.usdCcl]: "dolar",
  [ANALYTICS_CATEGORY.usdc]: "cripto",
  [ANALYTICS_CATEGORY.usdt]: "cripto",
  [ANALYTICS_CATEGORY.btc]: "cripto",
  [ANALYTICS_CATEGORY.eth]: "cripto",
  [ANALYTICS_CATEGORY.remesas]: "remesas",
  [ANALYTICS_CATEGORY.paginaAmiga]: "paginas-amigas",
  [ANALYTICS_CATEGORY.sponsors]: "sponsors",
  [ANALYTICS_CATEGORY.otrosEnlaces]: "otros-enlaces",
  [ANALYTICS_CATEGORY.sinClasificar]: "sin-clasificar",
};

/** Category → icon (the currency icons of the navigation). */
const CATEGORY_ICON: Readonly<Record<AnalyticsCategory, string>> = {
  [ANALYTICS_CATEGORY.usd]: TRAFFIC_SECTIONS.usd.icon,
  [ANALYTICS_CATEGORY.usdCcl]: TRAFFIC_SECTIONS["usd-ccl"].icon,
  [ANALYTICS_CATEGORY.usdc]: TRAFFIC_SECTIONS.usdc.icon,
  [ANALYTICS_CATEGORY.usdt]: TRAFFIC_SECTIONS.usdt.icon,
  [ANALYTICS_CATEGORY.btc]: TRAFFIC_SECTIONS.btc.icon,
  [ANALYTICS_CATEGORY.eth]: TRAFFIC_SECTIONS.eth.icon,
  [ANALYTICS_CATEGORY.remesas]: TRAFFIC_SECTIONS.remesas.icon,
  [ANALYTICS_CATEGORY.paginaAmiga]: ANALYTICS_SECTIONS["paginas-amigas"].icon,
  [ANALYTICS_CATEGORY.sponsors]: ANALYTICS_SECTIONS.sponsors.icon,
  [ANALYTICS_CATEGORY.otrosEnlaces]: ANALYTICS_SECTIONS["otros-enlaces"].icon,
  [ANALYTICS_CATEGORY.sinClasificar]: ANALYTICS_SECTIONS["sin-clasificar"].icon,
};

/** Lowercase, no accents, only `[a-z0-9]`: makes matching case/spacing insensitive. */
export function categoryKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const CATEGORY_BY_KEY = new Map<string, AnalyticsCategory>(
  Object.values(ANALYTICS_CATEGORY).map((category) => [
    categoryKey(category),
    category,
  ]),
);

/** Canonical category for a label (case/accents ignored), or `undefined`. */
export function canonicalCategory(
  value: string | null | undefined,
): AnalyticsCategory | undefined {
  return value ? CATEGORY_BY_KEY.get(categoryKey(value)) : undefined;
}

/** Section of a category; non-canonical categories fall back to "Otros enlaces". */
export function sectionForCategory(category: string): AnalyticsSectionKey {
  const canonical = canonicalCategory(category);
  return canonical ? CATEGORY_SECTION[canonical] : "otros-enlaces";
}

export function analyticsSectionLabel(section: string): string {
  return (
    (ANALYTICS_SECTIONS as Record<string, { label: string }>)[section]?.label ??
    section
  );
}

export function analyticsSectionIcon(section: string): string | undefined {
  return (ANALYTICS_SECTIONS as Record<string, { icon?: string }>)[section]
    ?.icon;
}

export function analyticsCategoryIcon(category: string): string | undefined {
  const canonical = canonicalCategory(category);
  return canonical ? CATEGORY_ICON[canonical] : undefined;
}
