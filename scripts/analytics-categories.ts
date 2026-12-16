/**
 * Category of an outbound click for the public analytics JSON
 * (`scripts/generate-analytics-api.ts`), resolved at generation time from what GA4 reports.
 *
 * Sources, in order:
 * 1. Non-provider destinations (friendly pages, GitHub, Cafecito…) → their own bucket.
 * 2. `sponsor_click` (counted as a provider click): the provider's own category from the
 *    catalogs, without page inference (the banner is site-wide); sponsors when unknown.
 * 3. `provider_click` `content_type` when it is a canonical category (sent since c34759c) or
 *    the `remesas` section.
 * 4. The page where the click happened (`pagePath`): `/remesas`, or the currency of `/`,
 *    `/usd/belo`, `/graficos/btc`… This also classifies GA's automatic `click`, which carries
 *    no category, and `provider_click` events sent before the canonical categories.
 * 5. Without a page: the catalogs that list the provider; otherwise unclassified.
 */
import {
  ANALYTICS_CATEGORY,
  analyticsCategoryForCurrency,
  canonicalCategory,
} from "../app/lib/analytics-categories";
import { currencyForPath, sectionForPath } from "../app/lib/traffic-sections";
import {
  EXTERNAL_RESOURCES,
  FRIENDLY_PAGES,
  nameKey,
} from "./analytics-providers";

export const CATEGORY = ANALYTICS_CATEGORY;

const PROVIDER_CATEGORY = new Map<string, string>([
  ...FRIENDLY_PAGES.map(
    (name) => [nameKey(name), CATEGORY.paginaAmiga] as const,
  ),
  ...EXTERNAL_RESOURCES.map(
    (name) => [nameKey(name), CATEGORY.sponsors] as const,
  ),
]);

/**
 * Sponsor banners that are plain links (their automatic `click` carries no event name of its
 * own). Host + path prefix, without scheme or `www.`.
 */
const SPONSOR_URL_PREFIXES = ["arqfinance.com/referrals/"];

function isSponsorUrl(url: string): boolean {
  const bare = url
    .trim()
    .replace(/^https?:\/\/(www\.)?/i, "")
    .toLowerCase();
  return SPONSOR_URL_PREFIXES.some((prefix) => bare.startsWith(prefix));
}

/** Categories that describe a product list (not sponsors, friendly pages or buckets). */
const PRODUCT_CATEGORIES = new Set<string>([
  CATEGORY.usd,
  CATEGORY.usdCcl,
  CATEGORY.usdc,
  CATEGORY.usdt,
  CATEGORY.btc,
  CATEGORY.eth,
  CATEGORY.remesas,
]);

export interface CategoryInput {
  eventName: string;
  providerName: string;
  /** Outbound URL as reported by GA. */
  url?: string | null;
  contentType?: string | null;
  section?: string | null;
  /** Page where the click happened; empty when GA did not report it. */
  pagePath?: string | null;
  /** Categories of the catalogs that list the provider. */
  providerCategories?: readonly string[];
}

/** Category from the page where the click happened, or `undefined` for pages without one. */
export function categoryForPage(pagePath: string): string | undefined {
  if (sectionForPath(pagePath) === "remesas") return CATEGORY.remesas;
  return analyticsCategoryForCurrency(currencyForPath(pagePath));
}

/** First product category of the catalogs that list the provider. */
function listedCategory(row: CategoryInput): string | undefined {
  return row.providerCategories?.find((category) =>
    PRODUCT_CATEGORIES.has(category),
  );
}

export function resolveCategory(row: CategoryInput): string {
  const byProvider = PROVIDER_CATEGORY.get(nameKey(row.providerName));
  if (byProvider) return byProvider;

  if (row.eventName === "sponsor_click")
    return listedCategory(row) ?? CATEGORY.sponsors;
  if (row.url && isSponsorUrl(row.url)) return CATEGORY.sponsors;

  if (row.eventName === "provider_click") {
    const explicit = canonicalCategory(row.contentType);
    if (explicit && PRODUCT_CATEGORIES.has(explicit)) return explicit;
    if ((row.section ?? "").trim() === "remesas") return CATEGORY.remesas;
  }

  const pagePath = (row.pagePath ?? "").trim();
  if (pagePath) {
    return categoryForPage(pagePath) ?? CATEGORY.otrosEnlaces;
  }

  return listedCategory(row) ?? CATEGORY.sinClasificar;
}
