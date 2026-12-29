import { describe, expect, it } from "vitest";
import { renderMeta } from "@/testing/shared/renderMeta";
import { pageMeta } from "./pageMeta";

describe("pageMeta", () => {
  it("title に「 | CANSHI」を付ける", () => {
    expect(renderMeta(pageMeta({ title: "設定" }), "/settings")).toEqual([
      { title: "設定 | CANSHI" },
    ]);
  });

  it.each(["/help", "/help/", "/help?householdId=home"])(
    "クロールさせるページでは、%s でもクエリと末尾の / を除いた URL を canonical にする",
    (url) => {
      expect(
        renderMeta(pageMeta({ title: "ヘルプ", canonical: true }), url),
      ).toContainEqual({
        tagName: "link",
        rel: "canonical",
        href: "https://canshi.app/help",
      });
    },
  );

  it("検索の対象にしない指定と、遷移先へ URL を送らない指定ができる", () => {
    const meta = pageMeta({ title: "招待", noindex: true, noReferrer: true });

    expect(renderMeta(meta, "/invitations/token")).toEqual([
      { title: "招待 | CANSHI" },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ]);
  });
});
