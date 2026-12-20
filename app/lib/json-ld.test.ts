import { describe, it } from "node:test";
import { expect } from "./testing/expect";
import {
  OPEN_DATA_LICENSE_URL,
  openDataDatasetJsonLd,
  quotesDatasetJsonLd,
  siteCreator,
} from "./json-ld";

describe("dataset JSON-LD", () => {
  it("declara license y creator en las estadísticas abiertas", () => {
    const dataset = openDataDatasetJsonLd(
      [{ title: "Resumen", file: "summary.json" }],
      (file) => `https://comparadolar.ar/api/analytics/${file}`,
    );

    expect(dataset.license).toBe(OPEN_DATA_LICENSE_URL);
    expect(dataset.creator).toEqual(siteCreator);
    expect(dataset["@type"]).toBe("Dataset");
    expect(dataset.description.length >= 50).toBe(true);
  });

  it("declara license y creator en las cotizaciones públicas", () => {
    const dataset = quotesDatasetJsonLd();
    expect(dataset.license).toBe(OPEN_DATA_LICENSE_URL);
    expect(dataset.creator).toEqual(siteCreator);
    expect(dataset.distribution[0]?.contentUrl).toBe(
      "https://api.comparadolar.ar/usd",
    );
  });
});
