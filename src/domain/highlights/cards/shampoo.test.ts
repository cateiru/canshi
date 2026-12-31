import { describe, expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { SHAMPOO_HIGHLIGHTS } from "./shampoo";

const DISABLED = { isEnabled: false, months: 2 };

/** `dates`（古い順）にシャンプーした猫の、`today` のハイライト */
const evaluate = (today: string, dates: string[], shampooElapsed = DISABLED) =>
  evaluateHighlightSet(SHAMPOO_HIGHLIGHTS, {
    today,
    sources: {
      shampooPerformedAts: dates.map((date) => new Date(`${date}T20:00:00Z`)),
    },
    settings: { shampooElapsed },
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (
  kind: string,
  ...args: Parameters<typeof evaluate>
): ReturnType<typeof evaluate>[number] | undefined =>
  evaluate(...args).find((highlight) => highlight.kind === kind);

// 73 日・67 日あいているため、ふだんの間隔は 70 日
const DATES = ["2026-06-21", "2026-09-02", "2026-11-08"];

it("記録がなければ、何も出さない", () => {
  expect(evaluate("2026-12-22", [], { isEnabled: true, months: 1 })).toEqual(
    [],
  );
});

describe("いつもの間隔より長め", () => {
  const kind = "shampooIntervalExceeded";

  it("ふだんの間隔を過ぎた日から、今回とふだんを比べて出す", () => {
    // 11 月 8 日から 70 日後は 1 月 17 日
    expect(find(kind, "2027-01-17", DATES)).toBe(undefined);
    expect(find(kind, "2027-01-18", DATES)?.text).toBe(
      "前回から71日。いつもの間隔より1日長めです。",
    );
    expect(find(kind, "2027-01-29", DATES)).toEqual({
      kind,
      group: "difference",
      recordTypes: ["shampoo"],
      recordedAt: new Date("2026-11-08T20:00:00Z"),
      hides: [{ kind: "shampooElapsed" }],
      text: "前回から82日。いつもの間隔より12日長めです。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              {
                label: "今回",
                value: 82,
                valueText: "82日",
                isEmphasized: true,
              },
              {
                label: "ふだん",
                value: 70,
                valueText: "70日",
                isEmphasized: false,
              },
            ],
          },
        ],
        note: null,
      },
    });
  });

  it("記録が 3 回に満たなければ出さない。同じ日の記録は 1 回とみなす", () => {
    const dates = DATES.slice(1);

    expect(find(kind, "2027-12-22", dates)).toBe(undefined);
    expect(find(kind, "2027-12-22", [...dates, "2026-11-08"])).toBe(undefined);
  });
});

describe("ことしの回数", () => {
  const kind = "shampooYearCount";

  it("月ごとの回数を縦棒にし、最後にシャンプーした月を強調する", () => {
    const highlight = find(kind, "2026-12-22", DATES);

    expect(highlight).toMatchObject({
      group: "habit",
      text: "ことしは3回シャンプーしました。",
      chart: { type: "column", average: null },
    });
    const chart = highlight?.chart;
    const columns = chart?.type === "column" ? chart.columns : [];
    expect(columns.map(({ value }) => value)).toEqual([
      0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0,
    ]);
    expect(columns.filter(({ isEmphasized }) => isEmphasized)).toEqual([
      { label: "11月", value: 1, valueText: "1回", isEmphasized: true },
    ]);
  });

  it("まだ来ていない月は、0 回と区別する", () => {
    const chart = find(kind, "2026-11-30", DATES)?.chart;

    expect(chart?.type === "column" && chart.columns.at(-1)).toEqual({
      label: "12月",
      value: null,
      valueText: null,
      isEmphasized: false,
    });
  });

  it("ことしの記録が 2 回になったら出し、年が変わったら数え直す", () => {
    expect(find(kind, "2026-12-31", DATES.slice(1))?.text).toBe(
      "ことしは2回シャンプーしました。",
    );
    expect(find(kind, "2026-12-31", ["2025-12-31", "2026-11-08"])).toBe(
      undefined,
    );
    expect(find(kind, "2027-01-01", DATES)).toBe(undefined);
  });
});

describe("ふだんの間隔", () => {
  const kind = "shampooUsualInterval";
  const barsOf = (...dates: string[]) => {
    const chart = find(kind, "2026-12-22", dates)?.chart;
    return chart?.type === "comparison"
      ? chart.groups[0].bars.map(({ label, valueText }) => [label, valueText])
      : undefined;
  };

  it("平均の間隔と、最近の 2 回の間隔を出す", () => {
    expect(find(kind, "2026-12-22", DATES)).toMatchObject({
      group: "habit",
      text: "平均70日ごとに、シャンプーしています。",
      chart: {
        groups: [{ bars: [{ isEmphasized: true }, { isEmphasized: false }] }],
      },
    });
    expect(barsOf(...DATES)).toEqual([
      ["9〜11月", "67日"],
      ["6〜9月", "73日"],
    ]);
  });

  it("2 つの間隔の名前が、同じ文字にならない", () => {
    expect(barsOf("2026-12-01", "2026-12-08", "2026-12-16")).toEqual([
      ["12/8〜16", "8日"],
      ["12/1〜8", "7日"],
    ]);
    expect(barsOf("2024-11-08", "2025-11-08", "2026-11-08")).toEqual([
      ["2025〜2026年", "365日"],
      ["2024〜2025年", "365日"],
    ]);
  });

  it("記録が 3 回に満たなければ出さない", () => {
    expect(barsOf(...DATES.slice(1))).toBe(undefined);
  });
});

describe("前回のシャンプーからの日数", () => {
  const kind = "shampooElapsed";
  const ENABLED = { isEnabled: true, months: 1 };

  it("「シャンプーの時期」の期間がたった日から、ふだんの間隔までの進み具合を出す", () => {
    expect(find(kind, "2026-12-07", DATES, ENABLED)).toBe(undefined);
    expect(find(kind, "2026-12-08", DATES, ENABLED)?.text).toBe(
      "前回のシャンプーから、30日たちました。",
    );
    expect(find(kind, "2026-12-22", DATES, ENABLED)).toMatchObject({
      group: "milestone",
      text: "前回のシャンプーから、44日たちました。",
      chart: {
        type: "progress",
        startLabel: "11月8日",
        currentLabel: "きょう",
        endLabel: "いつも 70日",
        progress: 44 / 70,
      },
    });
  });

  it("ふだんの間隔がわからないとき・もう過ぎたときは、文だけにする", () => {
    expect(find(kind, "2026-12-22", ["2026-11-08"], ENABLED)).toMatchObject({
      text: "前回のシャンプーから、44日たちました。",
      chart: null,
    });
    expect(find(kind, "2027-01-17", DATES, ENABLED)?.chart).toMatchObject({
      progress: 1,
    });
    expect(find(kind, "2027-01-18", DATES, ENABLED)?.chart).toBe(null);
  });

  it("通知をオフにしているときは出さない", () => {
    expect(find(kind, "2026-12-22", DATES, DISABLED)).toBe(undefined);
  });
});
