import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isSvgImageUrl } from "./image-url";

describe("isSvgImageUrl", () => {
  it("detects .svg paths", () => {
    assert.equal(
      isSvgImageUrl("https://api.argentinadatos.com/static/logos/global66.svg"),
      true,
    );
    assert.equal(
      isSvgImageUrl(
        "https://api.argentinadatos.com/static/logos/takenos.svg?v=1",
      ),
      true,
    );
  });

  it("rejects raster logos", () => {
    assert.equal(
      isSvgImageUrl("https://api.argentinadatos.com/static/logos/astropay.png"),
      false,
    );
    assert.equal(isSvgImageUrl("/assets/logo.webp"), false);
    assert.equal(isSvgImageUrl(null), false);
  });
});
