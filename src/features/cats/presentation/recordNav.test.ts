import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RECORD_NAV_ITEMS, recordPagePath } from "./recordNav";

describe("猫の詳細の記録の導線", () => {
  it("記録の種類は重ならない（同じページにある ViewTransition の名前が重なるとエラーになるため）", () => {
    const pages = RECORD_NAV_ITEMS.map((item) => item.page);
    expect(new Set(pages).size).toBe(pages.length);
  });

  it.each(RECORD_NAV_ITEMS)(
    "$label の移動先のページの見出しは、押したアイコンを引き継ぐ",
    ({ page }) => {
      const source = readFileSync(
        join(
          process.cwd(),
          "src/app",
          recordPagePath("[catId]", page),
          "page.tsx",
        ),
        "utf8",
      );
      expect(source).toContain(
        `iconTransition={recordIconTransition("${page}")}`,
      );
    },
  );
});
