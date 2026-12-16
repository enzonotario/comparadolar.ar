import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { categoryForPage, resolveCategory } from "./analytics-categories";

describe("categoryForPage", () => {
  it("uses the currency of the page", () => {
    assert.equal(categoryForPage("/"), "Dólar");
    assert.equal(categoryForPage("/usd/belo"), "Dólar");
    assert.equal(categoryForPage("/usd-ccl"), "Dólar CCL");
    assert.equal(categoryForPage("/btc/lemoncash"), "Bitcoin");
    assert.equal(categoryForPage("/graficos/usdt"), "USDT");
    assert.equal(categoryForPage("/terminal/eth?x=1"), "Ethereum");
    assert.equal(categoryForPage("/remesas"), "Remesas");
    assert.equal(categoryForPage("/about"), undefined);
  });
});

describe("resolveCategory", () => {
  it("gives sponsor_click the provider's own category, without page inference", () => {
    assert.equal(
      resolveCategory({
        eventName: "sponsor_click",
        providerName: "Cocos",
        pagePath: "/btc",
        providerCategories: ["Sponsors y recursos externos", "Dólar", "USDC"],
      }),
      "Dólar",
    );
    assert.equal(
      resolveCategory({
        eventName: "sponsor_click",
        providerName: "ARQ",
        url: "https://www.arqfinance.com/referrals/arr",
        pagePath: "/",
        providerCategories: ["Remesas"],
      }),
      "Remesas",
    );
    assert.equal(
      resolveCategory({
        eventName: "sponsor_click",
        providerName: "Desconocido",
        pagePath: "/usd",
        providerCategories: [],
      }),
      "Sponsors y recursos externos",
    );
    assert.equal(
      resolveCategory({
        eventName: "sponsor_click",
        providerName: "dolarya.info",
        pagePath: "/usd",
      }),
      "Página Amiga",
    );
  });

  it("classifies friendly pages and resources first", () => {
    assert.equal(
      resolveCategory({
        eventName: "click",
        providerName: "dolarya.info",
        pagePath: "/usd",
      }),
      "Página Amiga",
    );
    assert.equal(
      resolveCategory({
        eventName: "click",
        providerName: "GitHub",
        pagePath: "/",
      }),
      "Sponsors y recursos externos",
    );
    assert.equal(
      resolveCategory({
        eventName: "click",
        providerName: "ARQ",
        url: "https://www.arqfinance.com/referrals/arr?x=1",
        pagePath: "/",
      }),
      "Sponsors y recursos externos",
    );
  });

  it("prefers a canonical content_type, then the remesas section", () => {
    assert.equal(
      resolveCategory({
        eventName: "provider_click",
        providerName: "Belo",
        contentType: "bitcoin",
        pagePath: "/usdc/belo",
      }),
      "Bitcoin",
    );
    assert.equal(
      resolveCategory({
        eventName: "provider_click",
        providerName: "Wise",
        contentType: "link",
        section: "remesas",
      }),
      "Remesas",
    );
  });

  it("falls back to the page, then to the catalogs", () => {
    assert.equal(
      resolveCategory({
        eventName: "provider_click",
        providerName: "Belo",
        contentType: "button",
        pagePath: "/usdc/belo",
      }),
      "USDC",
    );
    assert.equal(
      resolveCategory({
        eventName: "click",
        providerName: "Algo",
        pagePath: "/mcp",
      }),
      "Otros enlaces",
    );
    assert.equal(
      resolveCategory({
        eventName: "click",
        providerName: "Belo",
        providerCategories: ["USDC"],
      }),
      "USDC",
    );
    assert.equal(
      resolveCategory({ eventName: "click", providerName: "Algo" }),
      "Sin clasificar (histórico)",
    );
  });
});
