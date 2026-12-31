import { describe, expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { VOMIT_TREND_HIGHLIGHTS } from "./trends";

/** 2026-12-22 に見たカード。出ていなければ undefined。記録は、日時（`2026-12-22T05:00`）を古い順に渡す */
const find = (kind: string, ...ats: string[]) =>
  evaluateHighlightSet(VOMIT_TREND_HIGHLIGHTS, {
    today: "2026-12-22",
    sources: {
      vomitRecords: ats.map((at) => ({
        occurredAt: new Date(`${at}:00Z`),
        hasBlood: false,
        hasForeignObject: false,
        lastFedAt: null,
      })),
    },
  }).find((highlight) => highlight.kind === kind);

it("記録がなければ、何も出さない", () => {
  expect(
    evaluateHighlightSet(VOMIT_TREND_HIGHLIGHTS, { today: "2026-12-22" }),
  ).toEqual([]);
});

/*
 * 時間帯の選び方は、うんちと同じ計算（`usualTimeContent`）を使い、`cards/poop/times.test.ts` で確かめている
 */
describe("多い時間帯", () => {
  const kind = "vomitUsualTime";
  const LATER = [
    "2026-10-20T06:10",
    "2026-11-10T21:30",
    "2026-12-01T06:50",
    "2026-12-20T05:40",
  ];

  it("きょうまでの 90 日に 5 回以上あれば、まとまっている時間帯を伝える", () => {
    expect(find(kind, "2026-09-24T05:00", ...LATER)).toEqual({
      kind,
      group: "habit",
      recordTypes: ["vomit"],
      recordedAt: new Date("2026-12-20T05:40:00Z"),
      text: "朝5時から7時ごろが多めです。",
      chart: {
        type: "time",
        times: ["05:00", "05:40", "06:10", "06:50", "21:30"],
      },
    });
    expect(find(kind, "2026-09-23T05:00", ...LATER)).toBe(undefined);
  });

  it("2 時間以内にまとまっていなければ出さない", () => {
    expect(
      find(
        kind,
        "2026-12-01T05:00",
        "2026-12-05T09:00",
        "2026-12-09T13:00",
        "2026-12-13T17:00",
        "2026-12-17T21:00",
      ),
    ).toBe(undefined);
  });
});

describe("いちばん多かった月", () => {
  const kind = "vomitTopMonth";
  const monthly = (month: string, count: number) =>
    Array.from({ length: count }, (_, index) => `${month}-0${index + 1}T05:00`);

  it("きょうの月までの 12 か月の回数を並べる。記録を始める前の月は null、記録のない月は 0 回にする", () => {
    const highlight = find(
      kind,
      ...monthly("2026-03", 1),
      ...monthly("2026-04", 4),
      ...monthly("2026-10", 2),
      "2026-12-20T05:00",
    );

    expect(highlight).toMatchObject({
      group: "habit",
      recordTypes: ["vomit"],
      recordedAt: new Date("2026-12-20T05:00:00Z"),
      text: "この1年は、4月がいちばん多めでした。",
      chart: { type: "column", average: null, note: null },
    });
    const chart = highlight?.chart;
    const columns = chart?.type === "column" ? chart.columns : [];
    expect(columns.map(({ label, value }) => [label, value])).toEqual([
      ["1月", null],
      ["2月", null],
      ["3月", 1],
      ["4月", 4],
      ["5月", 0],
      ["6月", 0],
      ["7月", 0],
      ["8月", 0],
      ["9月", 0],
      ["10月", 2],
      ["11月", 0],
      ["12月", 1],
    ]);
    expect(columns.filter(({ isEmphasized }) => isEmphasized)).toEqual([
      { label: "4月", value: 4, valueText: "4回", isEmphasized: true },
    ]);
  });

  it("記録を始めてから 6 か月たっていなければ出さない", () => {
    const later = monthly("2026-10", 5);

    expect(find(kind, "2026-06-23T05:00", ...later)).toBe(undefined);
    expect(find(kind, "2026-06-22T05:00", ...later)).not.toBe(undefined);
  });

  it("12 か月の回数が、合わせて 6 回に満たなければ出さない", () => {
    // 去年の同じ月は数えない
    const old = monthly("2025-12", 3);

    expect(find(kind, ...old, ...monthly("2026-01", 5))).toBe(undefined);
    expect(find(kind, ...old, ...monthly("2026-01", 6))?.text).toBe(
      "この1年は、1月がいちばん多めでした。",
    );
  });

  it("いちばん多い月が 1 つに決まらなければ出さない", () => {
    expect(find(kind, ...monthly("2026-04", 3), ...monthly("2026-10", 3))).toBe(
      undefined,
    );
  });
});
