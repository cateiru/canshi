import { describe, expect, it } from "vitest";
import {
  PAGE_CROSSFADE_CLASS,
  pageTransitionName,
  pageTransitionUpdate,
} from "./pageCrossfade";

describe("pageTransitionName", () => {
  it("英数字と - はそのまま使い、ほかの文字は _ と文字コードで表す", () => {
    expect(pageTransitionName("/")).toBe("page_2f_");
    expect(pageTransitionName("/cats/1f6c-43ea/timeline")).toBe(
      "page_2f_cats_2f_1f6c-43ea_2f_timeline",
    );
    expect(pageTransitionName("/help/%E3%81%AD")).toBe(
      "page_2f_help_2f__25_E3_25_81_25_AD",
    );
    expect(pageTransitionName("/ねこ")).toBe("page_2f__306d__3053_");
  });

  it("view-transition-name に使える文字だけになる", () => {
    for (const pathname of ["/", "/cats/new", "/a_b/c.d", "/ねこ/🐈"]) {
      expect(pageTransitionName(pathname)).toMatch(/^[A-Za-z0-9_-]+$/);
    }
  });

  it("違うページには違う名前を付ける", () => {
    const pathnames = ["/cats", "/cats/", "/cats_2f_", "/cats/new", "/cat/s"];
    const names = new Set(pathnames.map(pageTransitionName));
    expect(names.size).toBe(pathnames.length);
  });
});

describe("pageTransitionUpdate", () => {
  it("別のページへ移るときはクロスフェードする", () => {
    expect(pageTransitionUpdate("/cats", "/cats/tama")).toBe(
      PAGE_CROSSFADE_CLASS,
    );
  });

  it("同じページの中の変化では動かさない", () => {
    expect(pageTransitionUpdate("/cats/tama", "/cats/tama")).toBe("none");
  });
});
