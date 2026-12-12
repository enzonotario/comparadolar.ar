/**
 * Logos and icons for the open analytics dashboard. Provider names come from
 * `scripts/generate-analytics-api.ts`, which also publishes their logos in `providers.json`
 * (from the same catalogs the site lists). Categories and sections use the currency icons of
 * the navigation.
 */
import {
  analyticsCategoryIcon,
  analyticsSectionIcon,
} from "./analytics-categories";

export interface PublishedProvider {
  name: string;
  slug?: string;
  logo?: string;
  urls?: string[];
  categories?: string[];
}

export interface ProvidersFile {
  providers: PublishedProvider[];
  generated_at?: string;
}

/** Same key as the generator (`nameKey`): case, accents and spacing ignored. */
export function providerNameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export type ProviderLogos = ReadonlyMap<string, string>;

export function buildProviderLogos(
  file: ProvidersFile | null | undefined,
): ProviderLogos {
  const logos = new Map<string, string>();
  for (const provider of file?.providers ?? []) {
    if (provider.logo) logos.set(providerNameKey(provider.name), provider.logo);
  }
  return logos;
}

const DOMAIN_NAME = /^[\w-]+(\.[\w-]+)+$/;

export interface OpenDataProviderAvatar {
  alt: string;
  src?: string;
  /** Neutral icon for website-like names (friendly pages, unmapped hosts). */
  icon?: string;
}

/**
 * Props for `UAvatar`: the logo when known, a globe for domain-like names, otherwise only
 * `alt`, which `UAvatar` renders as initials.
 */
export function openDataProviderAvatar(
  name: string,
  logos: ProviderLogos,
): OpenDataProviderAvatar {
  const src = logos.get(providerNameKey(name));
  if (src) return { alt: name, src };
  if (DOMAIN_NAME.test(name.trim()))
    return { alt: name, icon: "i-lucide-globe" };
  return { alt: name };
}

/** Icon for "all sections" selectors. */
export const OPEN_DATA_ALL_SECTIONS_ICON = "i-lucide-layout-grid";

/** Icon when a category or section has none of its own. */
export const OPEN_DATA_FALLBACK_ICON = "i-lucide-tag";

export function openDataCategoryIcon(category: string): string {
  return analyticsCategoryIcon(category) ?? OPEN_DATA_FALLBACK_ICON;
}

export function openDataSectionIcon(section: string): string {
  return analyticsSectionIcon(section) ?? OPEN_DATA_FALLBACK_ICON;
}
