import { describe, expect, it } from "vitest";
import { TERMS_ENACTED_ON } from "./constants";
import { TERMS_ARTICLES } from "./terms";

describe("TERMS_ARTICLES", () => {
  it("条の ID はページ内リンクに使うため重ならない", () => {
    const ids = TERMS_ARTICLES.map((article) => article.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("どの条にも項が 1 つ以上ある", () => {
    for (const article of TERMS_ARTICLES) {
      expect(article.clauses.length).toBeGreaterThan(0);
    }
  });
});

describe("TERMS_ENACTED_ON", () => {
  it("YYYY-MM-DD の実在する日付", () => {
    expect(TERMS_ENACTED_ON).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(`${TERMS_ENACTED_ON}T00:00:00Z`).toISOString()).toBe(
      `${TERMS_ENACTED_ON}T00:00:00.000Z`,
    );
  });
});
