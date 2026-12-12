import { describe, it } from "node:test";
import { expect } from "./testing/expect";
import {
  buildProviderLogos,
  OPEN_DATA_FALLBACK_ICON,
  openDataCategoryIcon,
  openDataProviderAvatar,
  openDataSectionIcon,
} from "./open-data-icons";

describe("open data icons", () => {
  const logos = buildProviderLogos({
    providers: [
      { name: "Global 66", logo: "https://x/global66.svg" },
      { name: "Sin logo" },
    ],
  });

  it("finds provider logos ignoring spacing and case", () => {
    expect(openDataProviderAvatar("Global66", logos)).toEqual({
      alt: "Global66",
      src: "https://x/global66.svg",
    });
  });

  it("uses a globe for domains and initials otherwise", () => {
    expect(openDataProviderAvatar("dolarya.info", logos).icon).toBe(
      "i-lucide-globe",
    );
    expect(openDataProviderAvatar("Sin logo", logos)).toEqual({
      alt: "Sin logo",
    });
    expect(buildProviderLogos(null).size).toBe(0);
  });

  it("maps categories and sections to navigation icons", () => {
    expect(openDataCategoryIcon("Bitcoin")).toBe("i-cryptocurrency-color:btc");
    expect(openDataCategoryIcon("dólar ccl")).toBe(
      "i-heroicons-building-library",
    );
    expect(openDataCategoryIcon("Otra cosa")).toBe(OPEN_DATA_FALLBACK_ICON);
    expect(openDataSectionIcon("remesas")).toBe("i-heroicons-banknotes");
  });
});
