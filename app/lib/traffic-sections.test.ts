import { describe, it } from "node:test";
import { expect } from "./testing/expect";
import { currencyForPath, sectionForPath } from "./traffic-sections";

describe("traffic sections", () => {
  it("groups paths by site section", () => {
    expect(sectionForPath("/")).toBe("usd");
    expect(sectionForPath("/usd/belo")).toBe("usd");
    expect(sectionForPath("/usd-ccl?x=1")).toBe("usd-ccl");
    expect(sectionForPath("/graficos/btc")).toBe("graficos");
    expect(sectionForPath("/about")).toBe("institucional");
    expect(sectionForPath("/datos-abiertos")).toBe("datos-abiertos");
    expect(sectionForPath("/wp-login.php")).toBe("otras");
    expect(sectionForPath("/otras")).toBe("otras");
  });

  it("finds the currency of a page", () => {
    expect(currencyForPath("/")).toBe("usd");
    expect(currencyForPath("/eth/binance")).toBe("eth");
    expect(currencyForPath("/terminal/usdt")).toBe("usdt");
    expect(currencyForPath("/remesas")).toBeUndefined();
    expect(currencyForPath("/graficos")).toBeUndefined();
  });
});
