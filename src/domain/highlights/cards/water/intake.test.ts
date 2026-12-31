import { describe, expect, it } from "vitest";
import type { HighlightWaterRecord } from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { waterRecord } from "@/testing/highlights/waterRecord";
import { WATER_INTAKE_HIGHLIGHTS } from "./intake";

/** 火曜日 */
const TODAY = "2026-12-22";

/** `daysAgo` 日前に飲んだ量。null は、残量のない記録 */
const water = (
  daysAgo: number,
  estimatedIntakeMl: number | null,
  hasSpill = false,
) => waterRecord(TODAY, daysAgo, { estimatedIntakeMl, hasSpill });

/** `firstDaysAgo` 日前から 1 日に 1 回ずつ飲んだ量 */
const daily = (firstDaysAgo: number, intakes: number[]) =>
  intakes.map((intake, index) => water(firstDaysAgo - index, intake));

const week = (intake: number, days = 7) => Array<number>(days).fill(intake);

const evaluate = (records: HighlightWaterRecord[]) =>
  evaluateHighlightSet(WATER_INTAKE_HIGHLIGHTS, {
    today: TODAY,
    sources: {
      waterRecords: records.toSorted(
        (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime(),
      ),
    },
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, records: HighlightWaterRecord[]) =>
  evaluate(records).find((highlight) => highlight.kind === kind);

describe("きのう飲んだ量", () => {
  const kind = "waterYesterdayIntake";
  /** きのうより前の 7 日 */
  const usual = daily(8, week(90));

  it("前の 7 日の平均の半分になったら、平均の点線を引いて出す", () => {
    expect(find(kind, [...usual, water(1, 46)])).toBe(undefined);

    const highlight = find(kind, [...usual, water(1, 45), water(0, 300)]);
    expect(highlight).toMatchObject({
      group: "attention",
      recordTypes: ["water"],
      recordedAt: water(1, 45).occurredAt,
      text: "きのう飲んだ量は、いつもの半分以下でした。",
      chart: { type: "column", average: 90, note: null },
    });
    const chart = highlight?.chart;
    const columns = chart?.type === "column" ? chart.columns : [];
    expect(columns.map(({ label, value }) => [label, value])).toEqual([
      ["火", 90],
      ["水", 90],
      ["木", 90],
      ["金", 90],
      ["土", 90],
      ["日", 90],
      ["月", 45],
    ]);
    expect(columns.filter(({ isEmphasized }) => isEmphasized)).toEqual([
      { label: "月", value: 45, valueText: "45", isEmphasized: true },
    ]);
  });

  it("前の 7 日の平均の 1.5 倍になったら出す", () => {
    expect(find(kind, [...usual, water(1, 134)])).toBe(undefined);
    expect(find(kind, [...usual, water(1, 135)])?.text).toBe(
      "きのう飲んだ量は、いつもの1.5倍以上でした。",
    );
  });

  it("こぼれた記録がある日は、多いとは伝えない。少ないことは伝える", () => {
    expect(find(kind, [...usual, water(1, 100), water(1, 100, true)])).toBe(
      undefined,
    );
    expect(find(kind, [...usual, water(1, 45, true)])).not.toBe(undefined);
  });

  it("1 日に何回か記録したときは足し、残量のない記録がある日は、日ごと除く", () => {
    const small = [water(1, 20), water(1, 25)];

    expect(find(kind, [...usual, ...small])).not.toBe(undefined);
    expect(find(kind, [...usual, ...small, water(1, null)])).toBe(undefined);
  });

  it("前の 7 日のうち、量のわかる日が 5 日に満たなければ出さない", () => {
    const yesterday = water(1, 45);

    expect(find(kind, [...daily(6, week(90, 5)), yesterday])).not.toBe(
      undefined,
    );
    expect(find(kind, [...daily(5, week(90, 4)), yesterday])).toBe(undefined);
    expect(
      find(kind, [...daily(6, week(90, 5)), water(4, null), yesterday]),
    ).toBe(undefined);
  });

  it("前の 7 日に飲んでいなければ、割合にできないため出さない", () => {
    expect(find(kind, [...daily(8, week(0)), water(1, 100)])).toBe(undefined);
  });
});

describe("週ごとの増え方", () => {
  const kind = "waterIntakeTrend";
  /** 3 週前から順に、週ごとの 1 日の平均 */
  const weeks = (...averages: number[]) =>
    averages.flatMap((average, index) => daily(28 - index * 7, week(average)));

  it("3 週続けて増え、合わせて 20% になったら、週ごとに並べて出す", () => {
    expect(find(kind, weeks(100, 106, 112, 119))).toBe(undefined);
    expect(find(kind, weeks(100, 106, 112, 120))).toEqual({
      kind,
      group: "attention",
      recordTypes: ["water"],
      recordedAt: water(1, 0).occurredAt,
      hides: [{ kind: "waterWeekIntakeChanged" }],
      text: "飲んだ量が、3週続けて増えています。",
      chart: {
        type: "column",
        columns: [
          ["3週前", 100],
          ["2週前", 106],
          ["先週", 112],
          ["今週", 120],
        ].map(([label, value]) => ({
          label,
          value,
          valueText: `${value}ml`,
          isEmphasized: label === "今週",
        })),
        average: null,
        note: null,
      },
    });
  });

  it("途中の週で増えていなければ出さない。減り続けたときも出さない", () => {
    expect(find(kind, weeks(100, 110, 110, 130))).toBe(undefined);
    expect(find(kind, weeks(130, 120, 110, 100))).toBe(undefined);
  });

  it("量のわかる日が 5 日に満たない週があれば出さない", () => {
    const records = weeks(100, 106, 112, 120);
    /** 2 週前の、はじめの `days` 日を除く */
    const without = (days: number) =>
      records.filter((_, index) => index < 7 || index >= 7 + days);

    expect(find(kind, without(2))).not.toBe(undefined);
    expect(find(kind, without(3))).toBe(undefined);
  });
});

describe("先週との違いと、1 日の平均", () => {
  const changed = "waterWeekIntakeChanged";
  const average = "waterDailyIntake";
  const previous = daily(14, week(100));
  const kindsOf = (records: HighlightWaterRecord[]) =>
    evaluate(records).map(({ kind }) => kind);

  it("差が 10% になったら、先週と比べて出す", () => {
    expect(kindsOf([...previous, ...daily(7, week(109))])).toEqual([average]);

    const records = [...previous, ...daily(7, week(110))];
    expect(kindsOf(records)).toEqual([changed]);
    expect(find(changed, records)).toEqual({
      kind: changed,
      group: "difference",
      recordTypes: ["water"],
      recordedAt: water(1, 0).occurredAt,
      text: "飲んだ量が、先週より1日10ml多めです。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              {
                label: "この7日",
                value: 110,
                valueText: "110ml",
                isEmphasized: true,
              },
              {
                label: "前の7日",
                value: 100,
                valueText: "100ml",
                isEmphasized: false,
              },
            ],
          },
        ],
        note: null,
      },
    });
  });

  it("減ったときは「少なめ」と伝える", () => {
    expect(find(changed, [...previous, ...daily(7, week(90))])?.text).toBe(
      "飲んだ量が、先週より1日10ml少なめです。",
    );
  });

  it("先週の量のわかる日が 5 日に満たなければ、1 日の平均だけを伝える", () => {
    const current = daily(7, week(150));

    expect(kindsOf([...daily(14, week(100, 5)), ...current])).toEqual([
      changed,
    ]);
    expect(kindsOf([...daily(14, week(100, 4)), ...current])).toEqual([
      average,
    ]);
  });

  it("1 日の平均は、残量のある日が 5 日以上のときに出し、残量のない日を 0ml と数えない", () => {
    const records = [
      ...daily(7, [90, 100]),
      water(5, null),
      water(4, 105),
      water(3, 100),
      water(1, 80),
      // 途中のきょう
      water(0, 300),
    ];
    const highlight = find(average, records);

    expect(highlight).toMatchObject({
      group: "habit",
      recordTypes: ["water"],
      recordedAt: water(1, 0).occurredAt,
      text: "飲んだ量は、1日平均95mlです。",
      chart: { type: "column", average: 95, note: null },
    });
    const chart = highlight?.chart;
    expect(
      chart?.type === "column" &&
        chart.columns.map(({ label, valueText }) => [label, valueText]),
    ).toEqual([
      ["火", "90"],
      ["水", "100"],
      ["木", null],
      ["金", "105"],
      ["土", "100"],
      ["日", null],
      ["月", "80"],
    ]);
    expect(evaluate([...records, water(1, null)])).toEqual([]);
  });

  it("こぼれた記録も、平均に入れる", () => {
    const records = [...daily(7, week(100, 6)), water(1, 170, true)];

    expect(find(average, records)?.text).toBe("飲んだ量は、1日平均110mlです。");
  });

  it("飲んだ量が 0ml の週は、平均を伝えない", () => {
    expect(evaluate(daily(7, week(0)))).toEqual([]);
  });
});

it("記録がなければ、何も出さない", () => {
  expect(evaluate([])).toEqual([]);
  expect(evaluate([water(1, null)])).toEqual([]);
});
