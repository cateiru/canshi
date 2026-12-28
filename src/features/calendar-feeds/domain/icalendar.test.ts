import { describe, expect, it } from "vitest";
import {
  escapeText,
  foldLine,
  formatUtcDateTime,
  serializeCalendar,
} from "./icalendar";

const encoder = new TextEncoder();

describe("escapeText", () => {
  it("バックスラッシュ・セミコロン・カンマをエスケープし、改行を \\n にする", () => {
    expect(escapeText("a\\b;c,d\ne\r\nf")).toBe("a\\\\b\\;c\\,d\\ne\\nf");
  });
});

describe("foldLine", () => {
  it("75 オクテット以下の行はそのまま返す", () => {
    const line = "a".repeat(75);
    expect(foldLine(line)).toBe(line);
  });

  it("75 オクテットを超える行を、続きの行の先頭に空白を付けて折り返す", () => {
    const folded = foldLine("a".repeat(160));
    const lines = folded.split("\r\n");
    expect(lines).toEqual([
      "a".repeat(75),
      ` ${"a".repeat(74)}`,
      ` ${"a".repeat(11)}`,
    ]);
  });

  it("日本語の文字の途中では切らず、どの行も 75 オクテット以下にする", () => {
    const line = `SUMMARY:${"たまのトイレ掃除".repeat(6)}`;
    const lines = foldLine(line).split("\r\n");
    expect(lines.length).toBeGreaterThan(1);
    for (const folded of lines) {
      expect(encoder.encode(folded).length).toBeLessThanOrEqual(75);
    }
    // 折り返しを戻すと元の行になる
    expect(
      lines.map((folded, i) => (i === 0 ? folded : folded.slice(1))).join(""),
    ).toBe(line);
  });

  it("サロゲートペアの文字（絵文字）を分けない", () => {
    const line = `SUMMARY:${"🐈".repeat(30)}`;
    for (const folded of foldLine(line).split("\r\n")) {
      expect(folded).not.toMatch(/[\uD800-\uDBFF]$/);
      expect(folded).not.toMatch(/^ ?[\uDC00-\uDFFF]/);
    }
  });
});

describe("formatUtcDateTime", () => {
  it("UTC の日時を基本形式で書く", () => {
    expect(formatUtcDateTime(new Date("2026-12-04T09:05:03.123Z"))).toBe(
      "20261204T090503Z",
    );
  });
});

describe("serializeCalendar", () => {
  const now = new Date("2026-12-04T00:00:00Z");

  it("予定がなくても、タイムゾーンを含む有効なカレンダーを書き出す", () => {
    expect(
      serializeCalendar({
        name: "CANSHI",
        refreshIntervalMinutes: 60,
        events: [],
        now,
      }),
    ).toBe(
      [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//CANSHI//CANSHI//JA",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "NAME:CANSHI",
        "X-WR-CALNAME:CANSHI",
        "REFRESH-INTERVAL;VALUE=DURATION:PT60M",
        "X-PUBLISHED-TTL:PT60M",
        "X-WR-TIMEZONE:Asia/Tokyo",
        "BEGIN:VTIMEZONE",
        "TZID:Asia/Tokyo",
        "BEGIN:STANDARD",
        "DTSTART:19700101T000000",
        "TZOFFSETFROM:+0900",
        "TZOFFSETTO:+0900",
        "TZNAME:JST",
        "END:STANDARD",
        "END:VTIMEZONE",
        "END:VCALENDAR",
        "",
      ].join("\r\n"),
    );
  });

  it("終日の予定と時刻のある予定を書き出す", () => {
    const ics = serializeCalendar({
      name: "CANSHI",
      refreshIntervalMinutes: 60,
      now,
      events: [
        {
          uid: "cleaning-1@canshi.app",
          summary: "たまのトイレ, 掃除",
          url: "https://canshi.app/cats/tama/cleaning",
          start: { kind: "date", date: "2026-12-05" },
          end: { kind: "date", date: "2026-12-06" },
        },
        {
          uid: "visit-1@canshi.app",
          summary: "たまの通院",
          start: { kind: "dateTime", at: new Date("2026-12-10T01:30:00Z") },
          rrule: "FREQ=YEARLY",
        },
      ],
    });
    const lines = ics.split("\r\n");
    expect(lines).toContain("DTSTART;VALUE=DATE:20261205");
    expect(lines).toContain("DTEND;VALUE=DATE:20261206");
    expect(lines).toContain("SUMMARY:たまのトイレ\\, 掃除");
    expect(lines).toContain("URL:https://canshi.app/cats/tama/cleaning");
    expect(lines).toContain("DTSTART:20261210T013000Z");
    expect(lines).toContain("RRULE:FREQ=YEARLY");
    expect(lines.some((line) => line.startsWith("DTEND:"))).toBe(false);
    expect(
      lines.filter((line) => line === "DTSTAMP:20261204T000000Z"),
    ).toHaveLength(2);
    expect(lines.filter((line) => line === "BEGIN:VEVENT")).toHaveLength(2);
  });

  it("URL に改行が混ざっても、別の行を作らない", () => {
    const ics = serializeCalendar({
      name: "CANSHI",
      refreshIntervalMinutes: 60,
      now,
      events: [
        {
          uid: "cleaning-1@canshi.app",
          summary: "たまの猫砂のお手入れ",
          url: "https://canshi.app/cats/tama\r\nSUMMARY:x",
          start: { kind: "date", date: "2026-12-05" },
        },
      ],
    });
    expect(ics.split("\r\n")).toContain(
      "URL:https://canshi.app/cats/tamaSUMMARY:x",
    );
  });
});
