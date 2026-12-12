/**
 * Historical short links (dub.link) used by the site, mapped to the provider they pointed to.
 * GA4 records the short URL as the outbound link, so without this map those clicks would be
 * attributed to "Dub.link".
 *
 * Derived once from git history (`git log -G 'dub\.(link|sh|co)'`): the footer's friendly pages
 * linked through these codes from 5b564d0 (initial commit) until c34759c replaced them with
 * direct URLs. They are the same codes comparatasas.ar used, so the targets are known.
 *
 * Keys are `host/code` without scheme, query string or trailing slash.
 */
export interface ShortLinkEntry {
  provider: string;
  /** Original URL behind the short link, when known. */
  target?: string;
  /** Commit where the short link appears. */
  source: string;
}

export const SHORT_LINKS: Readonly<Record<string, ShortLinkEntry>> = {
  "dub.link/asxwg8M": {
    provider: "dolarya.info",
    target: "https://www.dolarya.info/?ref=comparatasas",
    source: "5b564d0",
  },
  "dub.link/l58DNjJ": {
    provider: "argentinadatos.com",
    target: "https://argentinadatos.com/?ref=comparatasas",
    source: "5b564d0",
  },
  "dub.link/cCOI35S": {
    provider: "dolarito.ar",
    target: "https://www.dolarito.ar/?ref=comparatasas",
    source: "5b564d0",
  },
  "dub.link/dh8pB0R": {
    provider: "impuestito.org",
    target: "https://www.impuestito.org/?ref=comparatasas",
    source: "5b564d0",
  },
};
