import { describe, expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { ADOPTION_HIGHLIGHTS } from "./adoption";

/** `adoptedAt` にお迎えした猫の、`today` のハイライト */
const evaluate = (
  adoptedAt: string | null,
  today: string,
  memorialDate: string | null = null,
) =>
  evaluateHighlightSet(ADOPTION_HIGHLIGHTS, {
    today,
    cat: { adoptedAt, memorialDate },
  });

/** `today` に出るカードの文。出すものがなければ undefined */
const textOf = (...args: Parameters<typeof evaluate>) => {
  const highlights = evaluate(...args);
  expect(highlights.length).toBeLessThanOrEqual(1);
  return highlights[0]?.text;
};

it("お迎え日がなければ、何も出さない", () => {
  expect(evaluate(null, "2026-12-22")).toEqual([]);
});

it("お迎えした日と、先の日付のお迎え日では、何も出さない", () => {
  expect(evaluate("2026-12-22", "2026-12-22")).toEqual([]);
  expect(evaluate("2026-12-23", "2026-12-22")).toEqual([]);
  expect(evaluate("2027-12-23", "2026-12-22")).toEqual([]);
});

it("メモリーへ移した猫には出さない", () => {
  expect(evaluate("2024-01-14", "2027-01-14", "2026-12-01")).toEqual([]);
});

describe("お迎え記念日", () => {
  it("30 日前から当日まで、前の記念日からの線と一緒に出す", () => {
    expect(textOf("2024-01-14", "2026-12-14")).toBe(undefined);
    expect(textOf("2024-01-14", "2026-12-15")).toBe(
      "お迎えから、あと30日で3年です。",
    );
    expect(evaluate("2024-01-14", "2026-12-22")).toEqual([
      {
        kind: "adoptionAnniversary",
        group: "milestone",
        recordTypes: ["adoption"],
        recordedAt: new Date("2026-12-22T00:00:00Z"),
        text: "お迎えから、あと23日で3年です。",
        chart: {
          type: "progress",
          startLabel: "2年",
          currentLabel: "きょう",
          endLabel: "1月14日 3年",
          progress: 1 - 23 / 365,
        },
      },
    ]);
    expect(evaluate("2024-01-14", "2027-01-14")).toMatchObject([
      {
        text: "お迎えから、きょうで3年です。",
        chart: { startLabel: "2年", endLabel: "1月14日 3年", progress: 1 },
      },
    ]);
    expect(textOf("2024-01-14", "2027-01-15")).toBe(undefined);
  });

  it("はじめての記念日は、お迎えからの線にする", () => {
    expect(evaluate("2026-01-14", "2026-12-22")).toMatchObject([
      {
        text: "お迎えから、あと23日で1年です。",
        chart: { startLabel: "お迎え", endLabel: "1月14日 1年" },
      },
    ]);
  });

  it("2 月 29 日のお迎えでは、うるう年でない年は 2 月 28 日にする", () => {
    expect(textOf("2024-02-29", "2027-02-28")).toBe(
      "お迎えから、きょうで3年です。",
    );
    expect(textOf("2024-02-29", "2027-03-01")).toBe(undefined);
    expect(textOf("2024-02-29", "2028-02-28")).toBe(
      "お迎えから、あと1日で4年です。",
    );
  });
});

describe("お迎えからの日数", () => {
  it("次の日から、100 日になるまで出す", () => {
    expect(textOf("2026-12-16", "2026-12-17")).toBe(
      "お迎えから、きょうで1日です。",
    );
    expect(evaluate("2026-12-16", "2026-12-22")).toEqual([
      {
        kind: "adoptionElapsed",
        group: "milestone",
        recordTypes: ["adoption"],
        recordedAt: new Date("2026-12-22T00:00:00Z"),
        text: "お迎えから、きょうで6日です。",
        chart: {
          type: "progress",
          startLabel: "12月16日",
          currentLabel: "きょう",
          endLabel: "1週間",
          progress: 6 / 7,
        },
      },
    ]);
    // 2027 年 3 月 26 日で、100 日
    expect(textOf("2026-12-16", "2027-03-26")).toBe(
      "お迎えから、きょうで100日です。",
    );
    expect(textOf("2026-12-16", "2027-03-27")).toBe(undefined);
  });

  it.each([
    ["2026-12-23", "1週間", 1],
    ["2026-12-24", "30日間", 8 / 30],
    ["2027-01-15", "30日間", 1],
    ["2027-01-16", "100日間", 31 / 100],
    ["2027-03-26", "100日間", 1],
  ])("%s の線は、終わりを「%s」にする", (today, endLabel, progress) => {
    expect(evaluate("2026-12-16", today)).toMatchObject([
      { chart: { startLabel: "12月16日", endLabel, progress } },
    ]);
  });
});
