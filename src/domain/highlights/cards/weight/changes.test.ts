import { describe, expect, it } from "vitest";
import type { Cat } from "@/db/schema";
import type { HighlightWeightRecord } from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { weightRecord } from "@/testing/highlights/weightRecord";
import { WEIGHT_CHANGE_HIGHLIGHTS } from "./changes";

const TODAY = "2026-12-22";

/** 指定した種類のカード。出ていなければ undefined。`records` は古い順に渡す */
const find = (
  kind: string,
  records: HighlightWeightRecord[],
  cat: Partial<Cat> = {},
) =>
  evaluateHighlightSet(WEIGHT_CHANGE_HIGHLIGHTS, {
    today: TODAY,
    cat: { birthDate: null, ...cat },
    sources: { weightRecords: records },
  }).find((highlight) => highlight.kind === kind);

type Found = ReturnType<typeof find>;

/** 折れ線の点（日付と、表示する値） */
const pointsOf = (highlight: Found) =>
  highlight?.chart?.type === "line"
    ? highlight.chart.lines[0].points.map(({ date, valueText }) => [
        date,
        valueText,
      ])
    : null;

/** 比較の横棒（名前と、表示する値） */
const barsOf = (highlight: Found) =>
  highlight?.chart?.type === "comparison"
    ? highlight.chart.groups[0].bars.map(({ label, valueText }) => [
        label,
        valueText,
      ])
    : null;

describe("この1ヶ月の増減", () => {
  const kind = "weightMonthChanged";

  it("1 か月前から最後の測定までを、折れ線にする", () => {
    const highlight = find(kind, [
      weightRecord("2026-10-01", 4.5),
      weightRecord("2026-11-22", 4.45),
      weightRecord("2026-12-02", 4.42),
      weightRecord(TODAY, 4.2),
    ]);

    expect(highlight).toMatchObject({
      group: "attention",
      recordTypes: ["weight"],
      recordedAt: new Date(`${TODAY}T19:00:00Z`),
      text: "この1ヶ月で0.25kg減りました。",
      chart: {
        type: "line",
        lines: [
          {
            title: null,
            startLabel: "11月22日",
            endLabel: "きょう",
            band: null,
          },
        ],
      },
    });
    expect(pointsOf(highlight)).toEqual([
      ["2026-11-22", "4.45"],
      ["2026-12-02", "4.42"],
      ["2026-12-22", "4.20"],
    ]);
  });

  it.each([
    [3.8, "この1ヶ月で0.20kg減りました。"],
    [3.81, undefined],
    [4.19, undefined],
    [4.2, "この1ヶ月で0.20kg増えました。"],
    // 人と一緒に量ったときの、引き算の誤差
    [64.2 - 60, "この1ヶ月で0.20kg増えました。"],
  ])("4.00kg から 5%% 以上変わったら出す（%skg）", (weightKg, text) => {
    expect(
      find(kind, [weightRecord("2026-11-22", 4), weightRecord(TODAY, weightKg)])
        ?.text,
    ).toBe(text);
  });

  it("ちょうど 1 か月前の記録がなければ、前後 14 日のうち、いちばん近い記録と比べる", () => {
    const dateOf = (...dates: string[]) =>
      pointsOf(
        find(kind, [
          ...dates.map((date) => weightRecord(date, 4.5)),
          weightRecord(TODAY, 4.2),
        ]),
      )?.[0][0];

    expect(dateOf("2026-11-07")).toBe(undefined);
    expect(dateOf("2026-11-08")).toBe("2026-11-08");
    expect(dateOf("2026-12-06")).toBe("2026-12-06");
    expect(dateOf("2026-12-07")).toBe(undefined);
    expect(dateOf("2026-11-10", "2026-12-02")).toBe("2026-12-02");
  });

  it("最後の測定から 14 日までは、その日付を添えて出す", () => {
    const evaluate = (date: string) =>
      find(kind, [weightRecord("2026-11-20", 4.5), weightRecord(date, 4.2)]);

    expect(evaluate("2026-12-07")).toBe(undefined);
    expect(evaluate("2026-12-08")?.chart).toMatchObject({
      lines: [{ startLabel: "11月20日", endLabel: "12月8日" }],
    });
  });

  it("1 歳になる前からの増加は出さない。減少は出す", () => {
    const evaluate = (birthDate: string, weightKg: number) =>
      find(
        kind,
        [weightRecord("2026-11-22", 3), weightRecord(TODAY, weightKg)],
        { birthDate },
      )?.text;

    expect(evaluate("2025-11-23", 3.3)).toBe(undefined);
    expect(evaluate("2025-11-22", 3.3)).toBe("この1ヶ月で0.30kg増えました。");
    expect(evaluate("2026-06-01", 2.7)).toBe("この1ヶ月で0.30kg減りました。");
  });
});

describe("前回との違い", () => {
  const kind = "weightSincePrevious";

  it("前回と今回を、日付を添えて比べる", () => {
    const highlight = find(kind, [
      weightRecord("2026-11-14", 4.18),
      weightRecord("2026-12-15", 4.2),
    ]);

    expect(highlight).toMatchObject({
      group: "difference",
      text: "前回より0.02kg増えました。",
      chart: {
        groups: [
          {
            bars: [
              { value: 4.2, isEmphasized: true },
              { value: 4.18, isEmphasized: false },
            ],
          },
        ],
      },
    });
    expect(barsOf(highlight)).toEqual([
      ["12月15日", "4.20kg"],
      ["11月14日", "4.18kg"],
    ]);
  });

  it("2 か月以内に 2 回以上の記録があるときに出す", () => {
    const evaluate = (date: string) =>
      find(kind, [weightRecord(date, 4.2), weightRecord(TODAY, 4.18)])?.text;

    expect(evaluate("2026-10-21")).toBe(undefined);
    expect(evaluate("2026-10-22")).toBe("前回より0.02kg減りました。");
    expect(find(kind, [weightRecord(TODAY, 4.18)])).toBe(undefined);
  });

  it("前回と同じ体重なら出さない。0.01kg に満たない違いも、同じとみなす", () => {
    const evaluate = (weightKg: number) =>
      find(kind, [
        weightRecord("2026-12-15", 4.2),
        weightRecord(TODAY, weightKg),
      ]);

    expect(evaluate(4.2)).toBe(undefined);
    expect(evaluate(4.204)).toBe(undefined);
    expect(evaluate(4.21)?.text).toBe("前回より0.01kg増えました。");
  });

  it("同じ日に量り直したら、最後の 1 回だけを使う", () => {
    const remeasured = [
      weightRecord(TODAY, 4.5, "08:00"),
      weightRecord(TODAY, 4.2),
    ];

    expect(find(kind, remeasured)).toBe(undefined);
    expect(
      find(kind, [weightRecord("2026-12-15", 4.18), ...remeasured])?.text,
    ).toBe("前回より0.02kg増えました。");
  });

  it("「この1ヶ月で」も前回と比べているときは出さない", () => {
    const records = [weightRecord("2026-11-22", 4.5), weightRecord(TODAY, 4.2)];

    expect(find("weightMonthChanged", records)).not.toBe(undefined);
    expect(find(kind, records)).toBe(undefined);
    // あいだにもう 1 回量っていれば、違うことを伝える
    expect(
      find(kind, [records[0], weightRecord("2026-12-08", 4.3), records[1]])
        ?.text,
    ).toBe("前回より0.10kg減りました。");
  });
});

describe("この半年の増減", () => {
  const kind = "weightHalfYearChanged";
  const evaluate = (...records: [date: string, weightKg: number][]) =>
    find(
      kind,
      records.map(([date, weightKg]) => weightRecord(date, weightKg)),
    );

  it("半年前から最後の測定までを、折れ線にする", () => {
    const highlight = evaluate(
      ["2026-05-01", 3.9],
      ["2026-06-22", 4.02],
      ["2026-09-01", 4.1],
      [TODAY, 4.2],
    );

    expect(highlight).toMatchObject({
      group: "difference",
      text: "この半年で0.18kg増えました。",
      chart: { lines: [{ startLabel: null, endLabel: null, band: null }] },
    });
    expect(pointsOf(highlight)).toEqual([
      ["2026-06-22", "4.02"],
      ["2026-09-01", "4.10"],
      ["2026-12-22", "4.20"],
    ]);
  });

  it.each([
    ["2026-05-21", undefined],
    ["2026-05-22", "この半年で0.20kg増えました。"],
    ["2026-08-22", "この4ヶ月で0.20kg増えました。"],
    ["2026-09-22", "この3ヶ月で0.20kg増えました。"],
    ["2026-09-23", undefined],
  ])(
    "%s からの記録なら、3 か月以上 7 か月以内のときに、月数を書く",
    (date, text) => {
      expect(evaluate([date, 4], ["2026-11-01", 4.1], [TODAY, 4.2])?.text).toBe(
        text,
      );
    },
  );

  it("3 回に満たないとき・同じ体重のとき・2 か月以上測っていないときは出さない", () => {
    expect(evaluate(["2026-06-22", 4], [TODAY, 4.2])).toBe(undefined);
    expect(evaluate(["2026-06-22", 4.2], ["2026-09-01", 4], [TODAY, 4.2])).toBe(
      undefined,
    );
    const old = [
      ["2026-06-22", 4],
      ["2026-09-01", 4.1],
    ] as [string, number][];
    expect(evaluate(...old, ["2026-10-21", 4.2])).toBe(undefined);
    expect(evaluate(...old, ["2026-10-22", 4.2])).not.toBe(undefined);
  });
});

describe("1年前との違い", () => {
  const kind = "weightYearChanged";
  const evaluate = (...records: [date: string, weightKg: number][]) =>
    find(
      kind,
      records.map(([date, weightKg]) => weightRecord(date, weightKg)),
    );

  it("1 年前にいちばん近い記録と、今の体重を比べる", () => {
    const highlight = evaluate(
      ["2025-11-30", 3.7],
      ["2025-12-20", 3.85],
      ["2026-01-10", 3.9],
      ["2026-12-15", 4.2],
    );

    expect(highlight).toMatchObject({
      group: "difference",
      text: "1年前より0.35kg増えました。",
    });
    expect(barsOf(highlight)).toEqual([
      ["いま", "4.20kg"],
      ["1年前", "3.85kg"],
    ]);
  });

  it("11〜13 か月前の記録があるときだけ出す", () => {
    const evaluateFrom = (date: string) => evaluate([date, 4.3], [TODAY, 4.2]);

    expect(evaluateFrom("2025-11-21")).toBe(undefined);
    expect(evaluateFrom("2025-11-22")).not.toBe(undefined);
    expect(evaluateFrom("2026-01-22")?.text).toBe(
      "1年前より0.10kg減りました。",
    );
    expect(evaluateFrom("2026-01-23")).toBe(undefined);
  });

  it("同じ体重のとき・2 か月以上測っていないときは出さない", () => {
    expect(evaluate(["2025-12-22", 4.2], [TODAY, 4.2])).toBe(undefined);
    expect(evaluate(["2025-12-22", 4], ["2026-10-21", 4.2])).toBe(undefined);
    expect(evaluate(["2025-12-22", 4], ["2026-10-22", 4.2])).not.toBe(
      undefined,
    );
  });
});

describe("これまででいちばんの記録", () => {
  const kind = "weightRecordBroken";
  /** 2025 年 12 月からの 5 日分の記録。3.85kg から 4.18kg */
  const past = [
    weightRecord("2025-12-10", 3.85),
    weightRecord("2026-02-10", 3.9),
    weightRecord("2026-05-10", 4.05),
    weightRecord("2026-08-10", 4.18),
    weightRecord("2026-11-10", 4.1),
  ];

  it("6 回以上の記録で、いちばん重く・軽くなったら出す", () => {
    const highlight = find(kind, [...past, weightRecord(TODAY, 4.2)]);

    expect(highlight).toMatchObject({
      group: "difference",
      text: "4.20kgは、これまででいちばん重い記録です。",
      chart: { lines: [{ startLabel: "2025年12月", endLabel: "いま" }] },
    });
    expect(pointsOf(highlight)).toHaveLength(6);
    expect(find(kind, [...past, weightRecord(TODAY, 3.8)])?.text).toBe(
      "3.80kgは、これまででいちばん軽い記録です。",
    );
    expect(find(kind, [...past.slice(1), weightRecord(TODAY, 4.2)])).toBe(
      undefined,
    );
  });

  it("これまでと同じ重さなら、更新とはみなさない", () => {
    for (const weightKg of [4.18, 4, 3.85]) {
      expect(find(kind, [...past, weightRecord(TODAY, weightKg)])).toBe(
        undefined,
      );
    }
  });

  it("同じ日に量り直す前の記録とも比べる", () => {
    expect(
      find(kind, [
        weightRecord("2025-12-10", 4.3, "08:00"),
        ...past,
        weightRecord(TODAY, 4.2),
      ]),
    ).toBe(undefined);
  });

  it("記録した日から 7 日間だけ出す", () => {
    expect(find(kind, [...past, weightRecord("2026-12-15", 4.2)])).toBe(
      undefined,
    );
    expect(find(kind, [...past, weightRecord("2026-12-16", 4.2)])).not.toBe(
      undefined,
    );
  });
});
