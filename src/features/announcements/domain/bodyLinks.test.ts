import { describe, expect, it } from "vitest";
import { splitAnnouncementBody } from "./bodyLinks";

/** URL に分けた部分だけを取り出す */
function urlsIn(body: string) {
  return splitAnnouncementBody(body)
    .filter(({ type }) => type === "url")
    .map(({ value }) => value);
}

describe("splitAnnouncementBody", () => {
  it("URL のない本文は、改行を含めてそのまま 1 つの文字にする", () => {
    expect(splitAnnouncementBody("1 行目\n2 行目")).toEqual([
      { type: "text", value: "1 行目\n2 行目" },
    ]);
  });

  it("文字と URL を並んでいる順に分ける", () => {
    expect(
      splitAnnouncementBody(
        "差分は\nhttps://canshi.app/privacy/changes/2026-12-28\nで見られます。",
      ),
    ).toEqual([
      { type: "text", value: "差分は\n" },
      {
        type: "url",
        value: "https://canshi.app/privacy/changes/2026-12-28",
      },
      { type: "text", value: "\nで見られます。" },
    ]);
  });

  it.each([
    ["日本語が続く", "https://canshi.app/helpをご覧ください。"],
    ["全角の句点", "https://canshi.app/help。"],
    ["全角の括弧", "（https://canshi.app/help）"],
    ["半角の括弧", "(https://canshi.app/help)"],
    ["半角のピリオド", "See https://canshi.app/help."],
  ])("URL の後の文字や記号はリンクに含めない（%s）", (_name, body) => {
    expect(urlsIn(body)).toEqual(["https://canshi.app/help"]);
  });

  it("クエリとハッシュ、末尾の / も URL に含める", () => {
    expect(
      urlsIn("https://example.com/a/?q=1&r=%E3%81%82#top と http://a.test/"),
    ).toEqual(["https://example.com/a/?q=1&r=%E3%81%82#top", "http://a.test/"]);
  });

  it("https・http 以外の URL はリンクにしない", () => {
    expect(urlsIn("javascript:alert(1) ftp://example.com https://")).toEqual(
      [],
    );
  });
});
