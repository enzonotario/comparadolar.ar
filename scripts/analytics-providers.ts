/**
 * Outbound link URL (GA4 `linkUrl`) → provider name for the public analytics JSON.
 *
 * Names come from ComparaDólar's own provider data: the provider catalogs served by
 * api.comparadolar.ar (`/{usd,usdc,usdt,btc,eth}/providers`, the same lists the site shows) and
 * the remesas institutions in `app/lib/remesas.ts`. Providers removed from the catalogs keep
 * their name through the previously published `providers.json`, so historical clicks do not
 * fall back to a hostname.
 */
import { getProviderDisplayName } from "../app/lib/provider-display";
import { REMESA_INSTITUTIONS } from "../app/lib/remesas";
import {
  ANALYTICS_CATEGORY,
  CURRENCY_CATEGORY,
} from "../app/lib/analytics-categories";
import { SHORT_LINKS } from "./data/short-links";

export const CATALOG_API_BASE = "https://api.comparadolar.ar";

/** Catalog APIs; `usd` also serves the `/usd-ccl` page. Order sets name priority. */
export const CATALOG_CURRENCIES = [
  "usd",
  "usdc",
  "usdt",
  "btc",
  "eth",
] as const;

export interface CatalogEntry {
  name: string;
  slug?: string;
  logo?: string;
  /** Outbound URLs of the provider (catalog `url`, remesas URL). */
  urls: string[];
  /** Categories whose pages list the provider (`Dólar`, `USDC`, `Remesas`…). */
  categories: string[];
}

/** Hosts of the URL shortener the site used before linking directly. */
const SHORT_LINK_HOSTS = new Set(["dub.link", "dub.sh", "dub.co"]);

/** Neutral bucket for short links missing from `SHORT_LINKS`; never shown as "Dub.link". */
export const UNRESOLVED_SHORT_LINK_PROVIDER = "Enlace acortado (histórico)";

/** Friendly pages linked from the footer (`TheFooter.vue`). */
export const FRIENDLY_PAGES = [
  "comparatasas.ar",
  "comparapix.ar",
  "comparatiendas.com.ar",
  "icons.com.ar",
  "dolarya.info",
  "argentinadatos.com",
  "dolarito.ar",
  "impuestito.org",
  "enqueinvierto.ar",
  "betece.app",
] as const;

/** Social profiles, donations and developer resources linked from the site. */
export const EXTERNAL_RESOURCES = [
  "GitHub",
  "Cafecito",
  "X (Twitter)",
  "API de ComparaDólar",
  "npm",
] as const;

/** Non-provider hosts → name. Matched with parent domains (`www.`/subdomains included). */
const EXTRA_HOST_PROVIDERS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(FRIENDLY_PAGES.map((page) => [page, page])),
  "github.com": "GitHub",
  "cafecito.app": "Cafecito",
  "x.com": "X (Twitter)",
  "twitter.com": "X (Twitter)",
  "api.comparadolar.ar": "API de ComparaDólar",
  "npmjs.com": "npm",
};

/**
 * Hosts shared by several catalog entries that are one brand for the dashboard
 * (`cocos.capital`: Cocos / Cocos Crypto). Other shared hosts take the most frequent name.
 */
const HOST_OVERRIDES: Readonly<Record<string, string>> = {
  "cocos.capital": "Cocos",
  "lbfinanzas.com": "LB Finanzas",
  "fiwind.io": "Fiwind",
  "uala.com.ar": "Ualá",
};

/** Lowercase, no accents, only `[a-z0-9]`: `Global 66` and `Global66` are one provider. */
export function nameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Former or alternate names → current provider name, matched by `nameKey` (any casing or
 * punctuation). ARQ was called DolarApp (stored rows and the `SRvfGi9` short link say
 * `DolarApp`) and its domain is `arqfinance.com`.
 */
const PROVIDER_NAME_ALIASES: Readonly<Record<string, readonly string[]>> = {
  ARQ: ["DolarApp", "DolarApi", "Arqfinance"],
};

const ALIAS_BY_KEY = new Map<string, string>(
  Object.entries(PROVIDER_NAME_ALIASES).flatMap(([name, aliases]) =>
    aliases.map((alias) => [nameKey(alias), name] as const),
  ),
);

/** Current name of a provider (`DolarApp` → `ARQ`); other names are returned unchanged. */
export function canonicalProviderName(name: string): string {
  return ALIAS_BY_KEY.get(nameKey(name)) ?? name;
}

function parseUrl(url: string): URL | null {
  try {
    return new URL(url.trim());
  } catch {
    return null;
  }
}

function bareHost(parsed: URL): string {
  return parsed.hostname.toLowerCase().replace(/^www\./, "");
}

/** `https://www.Foo.com/a/?ref=x#y` → `foo.com/a`. */
export function normalizeUrl(url: string): string | null {
  const parsed = parseUrl(url);
  if (!parsed) return null;
  const path = parsed.pathname.replace(/\/+$/, "").toLowerCase();
  return `${bareHost(parsed)}${path}`;
}

/** Host and parent domains, most specific first: `a.b.com.ar` → `a.b.com.ar`, `b.com.ar`, `com.ar`. */
function hostCandidates(hostname: string): string[] {
  const labels = hostname.split(".");
  const candidates: string[] = [];
  for (let i = 0; i <= labels.length - 2; i++)
    candidates.push(labels.slice(i).join("."));
  return candidates;
}

/**
 * Provider behind a historical short link, `UNRESOLVED_SHORT_LINK_PROVIDER` for unknown codes,
 * or `null` when the URL is not a short link.
 */
export function resolveShortLink(url: string): string | null {
  const parsed = parseUrl(url);
  if (!parsed) return null;
  const host = bareHost(parsed);
  if (!SHORT_LINK_HOSTS.has(host)) return null;
  const code = parsed.pathname.replace(/^\/+|\/+$/g, "");
  return (
    SHORT_LINKS[`${host}/${code}`]?.provider ?? UNRESOLVED_SHORT_LINK_PROVIDER
  );
}

/** `foo-bar.com.ar` → `Foo-bar`: last resort for hosts outside every list. */
export function hostnameLabel(hostname: string): string {
  const clean = hostname
    .replace(/^www\./, "")
    .replace(/\.com\.ar$/, "")
    .replace(/\.com$/, "")
    .replace(/\.ar$/, "");
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/** Most frequent name; ties go to the shortest, then alphabetical. */
function pickName(counts: Map<string, number>): string {
  return [...counts.entries()].sort(
    (a, b) =>
      b[1] - a[1] || a[0].length - b[0].length || a[0].localeCompare(b[0]),
  )[0]![0];
}

export interface ProviderDirectory {
  /** Provider name for an outbound URL (never empty for a non-empty URL). */
  resolve(url: string): string;
  /** Categories whose pages list the provider, or `[]` when unknown. */
  categoriesOf(name: string): string[];
  /** Catalog entries keyed by their display name, for `providers.json`. */
  entries(): CatalogEntry[];
}

export function createProviderDirectory(
  catalog: readonly CatalogEntry[],
): ProviderDirectory {
  // Display name per key: first seen wins (catalog order = priority).
  const displayByKey = new Map<string, string>();
  const canonical = (raw: string) => {
    const name = canonicalProviderName(raw);
    const key = nameKey(name);
    if (!key) return name;
    const known = displayByKey.get(key);
    if (known) return known;
    displayByKey.set(key, name);
    return name;
  };

  const merged = new Map<string, CatalogEntry>();
  for (const entry of catalog) {
    const name = canonical(entry.name);
    const current = merged.get(name) ?? { name, urls: [], categories: [] };
    current.slug ??= entry.slug;
    current.logo ??= entry.logo;
    for (const url of entry.urls)
      if (!current.urls.includes(url)) current.urls.push(url);
    for (const category of entry.categories)
      if (!current.categories.includes(category))
        current.categories.push(category);
    merged.set(name, current);
  }
  for (const name of Object.values(EXTRA_HOST_PROVIDERS)) canonical(name);

  const byUrl = new Map<string, Map<string, number>>();
  const byHost = new Map<string, Map<string, number>>();
  const count = (
    map: Map<string, Map<string, number>>,
    key: string,
    name: string,
  ) => {
    const counts = map.get(key) ?? new Map<string, number>();
    counts.set(name, (counts.get(name) ?? 0) + 1);
    map.set(key, counts);
  };
  for (const entry of catalog) {
    const name = canonical(entry.name);
    for (const url of entry.urls) {
      const normalized = normalizeUrl(url);
      const parsed = parseUrl(url);
      if (!normalized || !parsed) continue;
      count(byUrl, normalized, name);
      count(byHost, bareHost(parsed), name);
    }
  }

  const cache = new Map<string, string>();

  function resolveUncached(url: string): string {
    const shortLink = resolveShortLink(url);
    if (shortLink) return canonical(shortLink);

    const parsed = parseUrl(url);
    if (!parsed || !parsed.hostname) return url.trim();
    const host = bareHost(parsed);
    const hosts = hostCandidates(host);

    for (const candidate of hosts) {
      const extra = EXTRA_HOST_PROVIDERS[candidate];
      if (extra) return canonical(extra);
    }

    for (const candidate of hosts) {
      const override = HOST_OVERRIDES[candidate];
      if (override) return canonical(override);
    }

    const exact = byUrl.get(normalizeUrl(url) ?? "");
    if (exact) return pickName(exact);

    for (const candidate of hosts) {
      const counts = byHost.get(candidate);
      if (counts) return pickName(counts);
    }

    return canonical(hostnameLabel(host));
  }

  return {
    resolve(url: string) {
      let name = cache.get(url);
      if (name === undefined) {
        name = resolveUncached(url);
        cache.set(url, name);
      }
      return name;
    },
    categoriesOf(name: string) {
      return merged.get(canonical(name))?.categories ?? [];
    },
    entries() {
      return [...merged.values()].sort((a, b) => a.name.localeCompare(b.name));
    },
  };
}

// ---------------------------------------------------------------------------
// Catalog sources
// ---------------------------------------------------------------------------

interface ApiProvider {
  slug?: string;
  name?: string;
  prettyName?: string;
  url?: string;
  logo?: string;
  logoUrl?: string;
}

/** Display name as the site shows it (`fiwind-mep` → Fiwind), without footnote marks. */
export function catalogDisplayName(provider: ApiProvider): string {
  return getProviderDisplayName(provider).replace(/\*+$/, "").trim();
}

/** One API catalog → entries for its currency category. */
export function catalogEntriesFromApi(
  currency: string,
  providers: readonly ApiProvider[],
): CatalogEntry[] {
  const category = CURRENCY_CATEGORY[currency];
  return providers.flatMap((provider) => {
    const name = catalogDisplayName(provider);
    if (!name) return [];
    const url = provider.url && provider.url !== "#" ? provider.url : undefined;
    return [
      {
        name,
        slug: provider.slug,
        logo: provider.logoUrl || provider.logo || undefined,
        urls: url ? [url] : [],
        categories: category ? [category] : [],
      },
    ];
  });
}

/** Remesas institutions from `app/lib/remesas.ts`. */
export function remesasCatalogEntries(): CatalogEntry[] {
  return Object.entries(REMESA_INSTITUTIONS).map(([slug, meta]) => ({
    name: meta.displayName,
    slug,
    logo: meta.logo,
    urls: meta.url ? [meta.url] : [],
    categories: [ANALYTICS_CATEGORY.remesas],
  }));
}

/** Entries of a previously published `providers.json` (fallback for removed providers). */
export function catalogEntriesFromPublished(value: unknown): CatalogEntry[] {
  const providers = (value as { providers?: unknown })?.providers;
  if (!Array.isArray(providers)) return [];
  return providers.flatMap((item) => {
    if (!item || typeof item.name !== "string" || !item.name) return [];
    return [
      {
        name: item.name,
        slug: typeof item.slug === "string" ? item.slug : undefined,
        logo: typeof item.logo === "string" ? item.logo : undefined,
        urls: Array.isArray(item.urls)
          ? item.urls.filter((url: unknown) => typeof url === "string")
          : [],
        categories: Array.isArray(item.categories)
          ? item.categories.filter((c: unknown) => typeof c === "string")
          : [],
      },
    ];
  });
}

/**
 * Live catalogs from api.comparadolar.ar. A failing currency is skipped with a warning: the
 * previous `providers.json` still names its providers.
 */
export async function fetchLiveCatalog(
  fetchJson: (url: string) => Promise<unknown> = async (url) => {
    const response = await fetch(url, {
      headers: { accept: "application/json" },
    });
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    return response.json();
  },
): Promise<CatalogEntry[]> {
  const entries: CatalogEntry[] = [];
  for (const currency of CATALOG_CURRENCIES) {
    const url = `${CATALOG_API_BASE}/${currency}/providers`;
    try {
      const data = await fetchJson(url);
      if (Array.isArray(data))
        entries.push(...catalogEntriesFromApi(currency, data as ApiProvider[]));
    } catch (error) {
      console.warn(
        `Provider catalog ${currency} unavailable:`,
        error instanceof Error ? error.message : error,
      );
    }
  }
  return entries;
}
