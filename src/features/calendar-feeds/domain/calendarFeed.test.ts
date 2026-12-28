import { describe, expect, it } from "vitest";
import {
  calendarFeedUrl,
  generateCalendarFeedToken,
  hashCalendarFeedToken,
  readCalendarFeedToken,
} from "./calendarFeed";

describe("generateCalendarFeedToken", () => {
  it("base64url の 43 文字のトークンを、毎回違う値で作る", () => {
    const token = generateCalendarFeedToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateCalendarFeedToken()).not.toBe(token);
  });
});

describe("hashCalendarFeedToken", () => {
  it("SHA-256 の 16 進文字列にする", async () => {
    expect(await hashCalendarFeedToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("readCalendarFeedToken", () => {
  const token = "a".repeat(43);

  it("`<トークン>.ics` からトークンを取り出す", () => {
    expect(readCalendarFeedToken(`${token}.ics`)).toBe(token);
  });

  it("拡張子がなくても取り出す", () => {
    expect(readCalendarFeedToken(token)).toBe(token);
  });

  it.each([
    "",
    ".ics",
    `${"a".repeat(42)}.ics`,
    `${"a".repeat(44)}.ics`,
    `${"a".repeat(42)}+.ics`,
    `${token}.ical`,
  ])("トークンの形でなければ null にする（%s）", (fileName) => {
    expect(readCalendarFeedToken(fileName)).toBeNull();
  });
});

describe("calendarFeedUrl", () => {
  it("オリジンとトークンから購読 URL を作る", () => {
    expect(calendarFeedUrl("https://canshi.app", "token")).toBe(
      "https://canshi.app/calendar/token.ics",
    );
  });
});
