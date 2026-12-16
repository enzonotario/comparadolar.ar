import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canonicalProviderName,
  catalogEntriesFromApi,
  catalogEntriesFromPublished,
  createProviderDirectory,
  remesasCatalogEntries,
  resolveShortLink,
  UNRESOLVED_SHORT_LINK_PROVIDER,
  type CatalogEntry,
} from "./analytics-providers";

const catalog: CatalogEntry[] = [
  ...catalogEntriesFromApi("usd", [
    {
      slug: "cocos",
      prettyName: "Cocos",
      url: "https://cocos.capital/?ref=comparadolar",
    },
    {
      slug: "global66",
      prettyName: "Global 66",
      url: "https://share.global66.com/COMPARADOLAR?ref=comparadolar",
    },
    {
      slug: "fiwind-mep",
      prettyName: "Fiwind MEP",
      url: "https://fiwind.io/?ref=comparadolar",
    },
    {
      slug: "cocos-bank",
      prettyName: "Cocos Bank",
      url: "https://www.voii.com.ar/?ref=comparadolar",
      logoUrl: "https://x/voii.png",
    },
  ]),
  ...catalogEntriesFromApi("usdc", [
    {
      slug: "cocoscrypto",
      prettyName: "Cocos Crypto",
      url: "https://cocos.capital/?ref=comparadolar",
    },
    {
      slug: "belo",
      prettyName: "Belo",
      url: "https://belo.app/?ref=comparadolar",
    },
  ]),
  ...remesasCatalogEntries(),
];
const directory = createProviderDirectory(catalog);

describe("provider resolution", () => {
  it("resolves catalog URLs ignoring scheme, www, query and trailing slash", () => {
    assert.equal(
      directory.resolve("https://belo.app/?ref=comparadolar"),
      "Belo",
    );
    assert.equal(directory.resolve("http://www.belo.app"), "Belo");
    assert.equal(directory.resolve("https://voii.com.ar/"), "Cocos Bank");
  });

  it("applies the site display names and brand overrides for shared hosts", () => {
    assert.equal(directory.resolve("https://fiwind.io/"), "Fiwind");
    assert.equal(
      directory.resolve("https://cocos.capital/?ref=comparadolar"),
      "Cocos",
    );
  });

  it("merges names that only differ in spacing or case", () => {
    // Remesas lists "Global66"; the USD catalog came first with "Global 66".
    assert.equal(
      directory.resolve("https://share.global66.com/x"),
      "Global 66",
    );
    assert.ok(!directory.entries().some((entry) => entry.name === "Global66"));
  });

  it("names friendly pages and resources, including subdomains", () => {
    assert.equal(
      directory.resolve("https://www.dolarya.info/?ref=comparadolar"),
      "dolarya.info",
    );
    assert.equal(
      directory.resolve("https://api.argentinadatos.com/v1"),
      "argentinadatos.com",
    );
    assert.equal(
      directory.resolve("https://github.com/enzonotario/comparadolar.ar"),
      "GitHub",
    );
    assert.equal(
      directory.resolve("https://api.comparadolar.ar/usd"),
      "API de ComparaDólar",
    );
  });

  it("maps historical dub.link short links", () => {
    assert.equal(directory.resolve("https://dub.link/asxwg8M"), "dolarya.info");
    assert.equal(
      resolveShortLink("https://dub.link/l58DNjJ/"),
      "argentinadatos.com",
    );
    assert.equal(resolveShortLink("https://dub.link/u4vEU9B"), "Plus");
    assert.equal(resolveShortLink("https://dub.link/qJbyCVK"), "Plus");
    assert.equal(
      resolveShortLink("https://dub.link/zzz"),
      UNRESOLVED_SHORT_LINK_PROVIDER,
    );
    assert.equal(resolveShortLink("https://belo.app"), null);
  });

  it("unifies ARQ's former names (DolarApp, DolarApi, Arqfinance) into ARQ", () => {
    for (const name of [
      "DolarApp",
      "dolarapp",
      "DolarApi",
      "DOLARAPI",
      "Arqfinance",
    ])
      assert.equal(canonicalProviderName(name), "ARQ");
    assert.equal(canonicalProviderName("Belo"), "Belo");
    assert.equal(directory.resolve("https://dub.link/SRvfGi9"), "ARQ");
    assert.equal(
      directory.resolve("https://www.dolarapp.com/es-AR?x=1"),
      "ARQ",
    );
    assert.equal(directory.resolve("https://dolarapi.com/v1/dolares"), "ARQ");
    assert.equal(
      directory.resolve("https://arqfinance.com/referrals/arr"),
      "ARQ",
    );
    assert.deepEqual(directory.categoriesOf("DolarApp"), ["Remesas"]);
  });

  it("falls back to a readable hostname for unknown hosts", () => {
    assert.equal(directory.resolve("https://www.ejemplo.com.ar/x"), "Ejemplo");
  });

  it("reports catalog categories, merged across currencies and remesas", () => {
    assert.deepEqual(directory.categoriesOf("Belo"), ["USDC", "Remesas"]);
    assert.deepEqual(directory.categoriesOf("Desconocido"), []);
  });

  it("keeps providers from a previously published providers.json", () => {
    const published = catalogEntriesFromPublished({
      providers: [
        {
          name: "Viejo",
          urls: ["https://viejo.com.ar/"],
          categories: ["Dólar"],
        },
        { bad: true },
      ],
    });
    const withHistory = createProviderDirectory([...catalog, ...published]);
    assert.equal(withHistory.resolve("https://viejo.com.ar/promo"), "Viejo");
    assert.deepEqual(withHistory.categoriesOf("Viejo"), ["Dólar"]);
  });
});
