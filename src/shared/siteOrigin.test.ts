import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SITE_ORIGIN } from "./siteOrigin";

describe("SITE_ORIGIN", () => {
  it("wrangler.toml の公開 URL と同じにする", () => {
    const config = readFileSync("wrangler.toml", "utf8");
    const { host } = new URL(SITE_ORIGIN);

    expect(config).toContain(`APP_ORIGIN = "${SITE_ORIGIN}"`);
    expect(config).toContain(`pattern = "${host}", custom_domain = true`);
  });
});
