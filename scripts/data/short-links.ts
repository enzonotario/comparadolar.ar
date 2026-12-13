/**
 * Historical short links (dub.link) used by the site, mapped to the provider they pointed to.
 * GA4 records the short URL as the outbound link, so without this map those clicks would be
 * attributed to "Dub.link".
 *
 * Derived once from git history (`git log -G 'dub\.(link|sh|co)'`):
 * - the footer's friendly pages linked through these codes from 5b564d0 (initial commit) until
 *   c34759c replaced them with direct URLs (the same codes comparatasas.ar used);
 * - the provider catalogs of the cron package (4b62b4c) linked every provider through dub.link;
 *   `api.comparadolar.ar/usd` on the Wayback Machine (2026-02-13) and the clicks on each
 *   provider's detail page confirm the mapping (`NvH9BHF` was shared by ICBC and Santander;
 *   both sources point to Santander);
 * - the sponsor banners linked through dub.link until the listed commits removed them.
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
  // Provider links from the quotes catalog (`packages/cron/src/quotes/config/metadata.ts`).
  "dub.link/u4vEU9B": { provider: "Plus", source: "4b62b4c" },
  "dub.link/ecLCdwr": { provider: "Plus Inversiones", source: "4b62b4c" },
  "dub.link/e4PeKZk": { provider: "Plus Crypto", source: "4b62b4c" },
  "dub.link/tT18MGA": { provider: "Tienda Dólar", source: "4b62b4c" },
  "dub.link/5o0yWSB": { provider: "Wallbit", source: "4b62b4c" },
  "dub.link/osslRdz": { provider: "Brubank", source: "4b62b4c" },
  "dub.link/HncCIkq": { provider: "Banco Credicoop", source: "4b62b4c" },
  "dub.link/chrfU2G": { provider: "Cocos", source: "4b62b4c" },
  "dub.link/mtzTzpC": { provider: "Ualá", source: "4b62b4c" },
  "dub.link/e0lG6UR": { provider: "Fiwind", source: "4b62b4c" },
  "dub.link/40NW6PW": { provider: "Banco Supervielle", source: "4b62b4c" },
  "dub.link/Q0lPbwN": { provider: "Banco Nación", source: "4b62b4c" },
  "dub.link/wmo1GqM": { provider: "Buenbit", source: "4b62b4c" },
  "dub.link/jMRNt4j": { provider: "Astropay", source: "4b62b4c" },
  "dub.link/NvH9BHF": { provider: "Banco Santander", source: "4b62b4c" },
  "dub.link/oT7ur1v": { provider: "Letsbit", source: "4b62b4c" },
  "dub.link/UjypBFp": { provider: "Naranja X", source: "4b62b4c" },
  "dub.link/jVyZKlN": { provider: "Banco Hipotecario", source: "4b62b4c" },
  "dub.link/CvRfi5B": { provider: "Allaria", source: "4b62b4c" },
  "dub.link/t4UkiYI": { provider: "Banco Ciudad", source: "4b62b4c" },
  "dub.link/iWTJa4A": { provider: "Banco Macro", source: "4b62b4c" },
  "dub.link/VPAthTs": { provider: "Banco Patagonia", source: "4b62b4c" },
  "dub.link/dDPJr7W": { provider: "Banco Provincia", source: "4b62b4c" },
  "dub.link/GNM1Goa": { provider: "Banco Galicia", source: "4b62b4c" },
  "dub.link/y2pdfLX": { provider: "Banco Comafi", source: "4b62b4c" },
  "dub.link/bWKKEiH": { provider: "BBVA", source: "4b62b4c" },
  // Provider links from the crypto catalog (`packages/cron/src/crypto/config/metadata.ts`).
  "dub.link/OrKhfuZ": { provider: "Ripio", source: "4b62b4c" },
  "dub.link/bNJaKBs": { provider: "Satoshi Tango", source: "4b62b4c" },
  "dub.link/44b3a0J": { provider: "Decrypto", source: "4b62b4c" },
  "dub.link/KqLwpyZ": { provider: "Lemon", source: "4b62b4c" },
  "dub.link/1ya54Mj": { provider: "Belo", source: "4b62b4c" },
  "dub.link/EtMlaZs": { provider: "Tienda Crypto", source: "4b62b4c" },
  "dub.link/fDGd79V": { provider: "Binance", source: "4b62b4c" },
  "dub.link/SRvfGi9": { provider: "DolarApp", source: "4b62b4c" },
  "dub.link/c7o2yjA": { provider: "Plus Crypto", source: "4b62b4c" },
  // Sponsor banners (`SponsorBanner`), removed in the listed commit.
  "dub.link/qJbyCVK": { provider: "Plus", source: "9cf2281^" },
  "dub.link/zrXkCIQ": { provider: "Cocos", source: "9cf2281^" },
  "dub.link/tCJUIQp": { provider: "Fiwind", source: "832ea0c^" },
};
