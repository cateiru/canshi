import { describe, expect, it } from "vitest";
import type {
  HighlightColumnChart,
  HighlightRankingChart,
} from "@/domain/highlights/charts";
import type { HighlightHospitalVisit } from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { hospitalVisit } from "@/testing/highlights/hospitalVisit";
import { HOSPITAL_VISIT_TREND_HIGHLIGHTS } from "./trends";

const TODAY = "2026-12-22";

const evaluate = (visits: HighlightHospitalVisit[], today = TODAY) =>
  evaluateHighlightSet(HOSPITAL_VISIT_TREND_HIGHLIGHTS, {
    today,
    sources: { hospitalVisits: visits },
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, ...args: Parameters<typeof evaluate>) =>
  evaluate(...args).find((highlight) => highlight.kind === kind);

it("記録がなければ、何も出さない", () => {
  expect(evaluate([])).toEqual([]);
});

describe("ことしの回数", () => {
  const kind = "hospitalVisitYearCount";

  it("月ごとの回数を縦棒にし、最後に通院した月を強調する", () => {
    const highlight = find(kind, [
      hospitalVisit("2025-12-31"),
      hospitalVisit("2026-04-18"),
      hospitalVisit("2026-10-05"),
      hospitalVisit("2026-12-15"),
    ]);

    expect(highlight).toMatchObject({
      group: "habit",
      recordTypes: ["hospitalVisit"],
      recordedAt: new Date("2026-12-15T10:00:00Z"),
      text: "ことしは3回通院しました。",
    });
    const chart = highlight?.chart as HighlightColumnChart;
    expect(chart.columns.map(({ value }) => value)).toEqual([
      0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1,
    ]);
    expect(chart.columns.filter(({ isEmphasized }) => isEmphasized)).toEqual([
      { label: "12月", value: 1, valueText: "1回", isEmphasized: true },
    ]);
  });

  it("まだ来ていない月は、0 回にしない", () => {
    const highlight = find(
      kind,
      [hospitalVisit("2026-01-10"), hospitalVisit("2026-02-20")],
      "2026-03-01",
    );

    const chart = highlight?.chart as HighlightColumnChart;
    expect(chart.columns.slice(0, 5).map(({ value }) => value)).toEqual([
      1,
      1,
      0,
      null,
      null,
    ]);
  });

  it("ことしの通院が 2 回になったら出し、同じ日の記録は 1 回と数える", () => {
    const visits = [
      hospitalVisit("2025-12-31"),
      hospitalVisit("2026-10-05", { reason: "下痢" }),
      hospitalVisit("2026-10-05", { reason: "ワクチン接種" }),
    ];

    expect(find(kind, visits)).toBe(undefined);
    expect(find(kind, [...visits, hospitalVisit("2026-12-15")])?.text).toBe(
      "ことしは2回通院しました。",
    );
  });
});

describe("同じ症状・理由の通院をくり返している", () => {
  const kind = "hospitalVisitRepeatedReason";

  it("この 1 年の回数を、きょうの月までの 12 か月の縦棒で伝える", () => {
    const highlight = find(kind, [
      hospitalVisit("2026-02-10"),
      hospitalVisit("2026-03-02", { reason: "下痢" }),
      hospitalVisit("2026-10-05", { reason: "下痢" }),
    ]);

    expect(highlight).toMatchObject({
      group: "habit",
      recordTypes: ["hospitalVisit"],
      recordedAt: new Date("2026-10-05T10:00:00Z"),
      text: "「下痢」での通院は、この1年で2回目です。",
    });
    const chart = highlight?.chart as HighlightColumnChart;
    // 通院を記録し始める前の月は、0 回とは言えない
    expect(chart.columns.map(({ value }) => value)).toEqual([
      null,
      0,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      1,
      0,
      0,
    ]);
    expect(chart.columns.filter(({ isEmphasized }) => isEmphasized)).toEqual([
      { label: "10月", value: 1, valueText: "1回", isEmphasized: true },
    ]);
  });

  it("理由が違っても、ひもづく症状の名前が同じなら、同じ通院とみなす", () => {
    const visits = [
      hospitalVisit("2026-08-01", { reason: "下痢" }),
      hospitalVisit("2026-10-05", { reason: "再診", symptomType: "下痢 " }),
    ];

    expect(find(kind, visits)?.text).toBe(
      "「下痢」での通院は、この1年で2回目です。",
    );
    // 理由が同じでも、症状が違えば別の通院とみなす
    expect(
      find(kind, [
        hospitalVisit("2026-08-01", { reason: "再診", symptomType: "涙目" }),
        hospitalVisit("2026-10-05", { reason: "再診", symptomType: "下痢" }),
      ]),
    ).toBe(undefined);
  });

  it("同じ日の記録と、12 か月より前の通院は数えない", () => {
    expect(
      find(kind, [hospitalVisit("2026-10-05"), hospitalVisit("2026-10-05")]),
    ).toBe(undefined);
    expect(
      find(kind, [hospitalVisit("2025-12-31"), hospitalVisit("2026-10-05")]),
    ).toBe(undefined);
    expect(
      find(kind, [hospitalVisit("2026-01-01"), hospitalVisit("2026-10-05")]),
    ).toBeDefined();
  });

  it("いくつもあれば回数の多いもの、同じ回数なら、最近のものを伝える", () => {
    const eyes = ["2026-05-01", "2026-12-15"].map((date) =>
      hospitalVisit(date, { reason: "涙目の診察" }),
    );
    const checkups = [hospitalVisit("2026-06-01"), hospitalVisit("2026-11-10")];
    const byDate = (visits: HighlightHospitalVisit[]) =>
      visits.toSorted((a, b) => a.visitedAt.getTime() - b.visitedAt.getTime());

    expect(find(kind, byDate([...eyes, ...checkups]))?.text).toBe(
      "「涙目の診察」での通院は、この1年で2回目です。",
    );
    expect(
      find(kind, byDate([...eyes, ...checkups, hospitalVisit("2026-09-01")]))
        ?.text,
    ).toBe("「定期検診」での通院は、この1年で3回目です。");
  });
});

describe("ことしの通院の費用", () => {
  const kind = "hospitalVisitYearExpense";
  const paid = (
    date: string,
    amountYen: number,
    values: Partial<HighlightHospitalVisit> = {},
    id = `${date}-${amountYen}`,
  ) => hospitalVisit(date, { expense: { id, amountYen }, ...values });

  it("合計を伝え、高いものから 3 つを並べる", () => {
    const highlight = find(kind, [
      paid("2025-12-31", 9000),
      paid("2026-02-01", 1100),
      paid("2026-04-18", 5500, { reason: "ワクチン接種" }),
      paid("2026-10-05", 4400, { reason: "下痢の診察" }),
      paid("2026-12-15", 3980, { reason: "涙目の診察" }),
      hospitalVisit("2026-12-20"),
    ]);

    expect(highlight).toEqual({
      kind,
      group: "habit",
      recordTypes: ["hospitalVisit"],
      recordedAt: new Date("2026-12-15T10:00:00Z"),
      text: "ことしの通院の費用は、14,980円です。",
      chart: {
        type: "ranking",
        items: [
          {
            label: "4月18日・ワクチン接種",
            value: 5500,
            valueText: "5,500円",
            isEmphasized: true,
          },
          {
            label: "10月5日・下痢の診察",
            value: 4400,
            valueText: "4,400円",
            isEmphasized: false,
          },
          {
            label: "12月15日・涙目の診察",
            value: 3980,
            valueText: "3,980円",
            isEmphasized: false,
          },
        ],
      },
    });
  });

  it("費用のある通院が 2 日になったら出す。0 円の日は数えない", () => {
    const visits = [
      paid("2025-12-31", 9000),
      paid("2026-04-18", 5500),
      paid("2026-10-05", 0),
    ];

    expect(find(kind, visits)).toBe(undefined);
    expect(find(kind, [...visits, paid("2026-12-15", 3980)])?.text).toBe(
      "ことしの通院の費用は、9,480円です。",
    );
  });

  it("いくつもの通院で分け合っている支出は、1 回だけ数える", () => {
    const highlight = find(kind, [
      paid("2026-04-18", 5500),
      paid("2026-10-05", 8000, { reason: "下痢" }, "shared"),
      paid("2026-10-05", 8000, { reason: "ワクチン接種" }, "shared"),
      // 受診日を直して、支出を分け合う通院の日がずれたもの
      paid("2026-10-06", 8000, { reason: "再診" }, "shared"),
    ]);

    expect(highlight?.text).toBe("ことしの通院の費用は、13,500円です。");
    const chart = highlight?.chart as HighlightRankingChart;
    expect(
      chart.items.map(({ label, valueText }) => [label, valueText]),
    ).toEqual([
      ["10月5日・下痢、ワクチン接種", "8,000円"],
      ["4月18日・定期検診", "5,500円"],
    ]);
  });
});
