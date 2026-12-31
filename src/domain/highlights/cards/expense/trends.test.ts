import { describe, expect, it } from "vitest";
import type { HighlightColumnChart } from "@/domain/highlights/charts";
import type { HighlightExpense } from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { expense } from "@/testing/highlights/expense";
import { EXPENSE_TREND_HIGHLIGHTS } from "./trends";

const TODAY = "2026-12-22";

const evaluate = (expenses: HighlightExpense[], today = TODAY) =>
  evaluateHighlightSet(EXPENSE_TREND_HIGHLIGHTS, {
    today,
    sources: { expenses },
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, ...args: Parameters<typeof evaluate>) =>
  evaluate(...args).find((highlight) => highlight.kind === kind);

/** 縦棒のラベルと値。色を付けたものは、値の文字も並べる */
const columnsOf = (highlight: ReturnType<typeof find>) => {
  const chart = highlight?.chart as HighlightColumnChart;
  return chart.columns.map(({ label, value, valueText, isEmphasized }) =>
    isEmphasized ? [label, value, valueText] : [label, value],
  );
};

it("記録がなければ、何も出さない", () => {
  expect(evaluate([])).toEqual([]);
});

describe("この 3 か月で、いちばん多い分類", () => {
  const kind = "expenseTopCategory";

  it("今月と前の 2 か月を分類ごとに合計し、上から 3 つを並べる", () => {
    const highlight = find(kind, [
      // 3 か月より前
      expense("2026-09-30", 90000, "toy"),
      expense("2026-10-01", 4400, "hospital"),
      expense("2026-10-10", 7930),
      expense("2026-11-10", 2020, "hygiene"),
      expense("2026-11-11", 500, "treat"),
      expense("2026-12-15", 3980, "hospital"),
    ]);

    expect(highlight).toEqual({
      kind,
      group: "habit",
      recordTypes: ["expense"],
      recordedAt: new Date("2026-12-15T00:00:00Z"),
      text: "この3ヶ月は、「病院」がいちばん多めです。",
      chart: {
        type: "ranking",
        items: [
          {
            label: "病院",
            value: 8380,
            valueText: "8,380円",
            isEmphasized: true,
          },
          {
            label: "ご飯",
            value: 7930,
            valueText: "7,930円",
            isEmphasized: false,
          },
          {
            label: "衛生用品",
            value: 2020,
            valueText: "2,020円",
            isEmphasized: false,
          },
        ],
      },
    });
  });

  it("分類が 2 つ以上あり、いちばん多いものが 1 つに決まるときだけ出す", () => {
    const food = expense("2026-12-01", 1000);

    expect(find(kind, [food, expense("2026-12-02", 1000)])).toBe(undefined);
    expect(find(kind, [food, expense("2026-12-02", 0, "toy")])).toBe(undefined);
    expect(find(kind, [food, expense("2026-12-02", 1000, "toy")])).toBe(
      undefined,
    );
    expect(find(kind, [food, expense("2026-12-02", 999, "toy")])).toBeDefined();
  });
});

describe("月の支出の平均", () => {
  const kind = "expenseMonthAverage";
  const months = [
    expense("2026-09-01", 8150),
    expense("2026-10-10", 5000),
    expense("2026-10-20", 1200, "toy"),
    expense("2026-11-15", 3981),
  ];

  it("先月までの 3 か月の合計を平均する。途中の今月は入れない", () => {
    const highlight = find(kind, [...months, expense("2026-12-01", 90000)]);

    expect(highlight).toMatchObject({
      group: "habit",
      recordTypes: ["expense"],
      recordedAt: new Date("2026-11-15T00:00:00Z"),
      text: "月の支出は、平均6,110円です。",
      chart: { type: "column", average: null, note: null },
    });
    expect(columnsOf(highlight)).toEqual([
      ["9月", 8150],
      ["10月", 6200],
      ["11月", 3981, "3,981円"],
    ]);
  });

  it("3 か月のどれかに支出がなければ出さない", () => {
    expect(find(kind, months)).toBeDefined();
    expect(find(kind, months.slice(0, -1))).toBe(undefined);
    expect(find(kind, [months[0], months[3]])).toBe(undefined);
  });

  it("支出の記録を月の途中で始めたときは、次の月から数える", () => {
    const started = expense("2026-09-02", 8150);

    expect(find(kind, [started, ...months.slice(1)])).toBe(undefined);
    expect(
      find(kind, [expense("2026-08-31", 1), started, ...months.slice(1)]),
    ).toBeDefined();
    // 年が明けると、10 月から 12 月までの 3 か月がそろう
    expect(
      find(
        kind,
        [started, ...months.slice(1), expense("2026-12-15", 1000)],
        "2027-01-01",
      ),
    ).toBeDefined();
  });
});

describe("1 年の合計", () => {
  const kind = "expenseYearTotal";
  /** 3 月から、8 月を除く 9 月まで、6 つの月にある支出 */
  const ofYear = [
    expense("2026-03-10", 1000),
    expense("2026-04-10", 5000),
    expense("2026-04-20", 5400, "hospital"),
    expense("2026-05-10", 2000),
    expense("2026-06-10", 3000),
    expense("2026-07-10", 4000),
    expense("2026-09-10", 10400),
  ];

  it("月ごとの合計を縦棒にし、いちばん多い月を強調する。同じ金額なら新しい月にする", () => {
    const highlight = find(kind, ofYear);

    expect(highlight).toMatchObject({
      group: "habit",
      recordTypes: ["expense"],
      recordedAt: new Date("2026-09-10T00:00:00Z"),
      text: "ことしの合計は、30,800円です。",
    });
    expect(columnsOf(highlight)).toEqual([
      // 記録を始める前の月は、0 円とは言えない
      ["1月", null],
      ["2月", null],
      ["3月", 1000],
      ["4月", 10400],
      ["5月", 2000],
      ["6月", 3000],
      ["7月", 4000],
      ["8月", 0],
      ["9月", 10400, "10,400円"],
      ["10月", 0],
      ["11月", 0],
      ["12月", 0],
    ]);
  });

  it("12 月と 1 月だけに出し、1 月は終わった年を伝える", () => {
    const text = (today: string) => find(kind, ofYear, today)?.text;

    expect(text("2026-11-30")).toBe(undefined);
    expect(text("2026-12-01")).toBe("ことしの合計は、30,800円です。");
    expect(text("2027-01-01")).toBe("2026年の合計は、30,800円です。");
    expect(text("2027-01-31")).toBe("2026年の合計は、30,800円です。");
    expect(text("2027-02-01")).toBe(undefined);
  });

  it("ほかの年の支出は数えない", () => {
    const highlight = find(
      kind,
      [expense("2025-12-31", 500), ...ofYear, expense("2027-01-01", 700)],
      "2027-01-05",
    );

    expect(highlight).toMatchObject({
      recordedAt: new Date("2026-09-10T00:00:00Z"),
      text: "2026年の合計は、30,800円です。",
    });
    expect(columnsOf(highlight)[0]).toEqual(["1月", 0]);
  });

  it("支出のある月が 6 つに満たなければ出さない", () => {
    expect(find(kind, ofYear.slice(1))).toBe(undefined);
  });
});

describe("前回ごはんを買ってからの日数", () => {
  const kind = "expenseFoodElapsed";
  /** 48 日ごとに買ったごはん */
  const purchases = [
    expense("2026-08-16", 4000),
    expense("2026-10-03", 4000),
    expense("2026-11-20", 4000),
  ];

  it("ふだんの間隔までの、進み具合を伝える", () => {
    const highlight = find(kind, [
      ...purchases,
      // ごはんではない支出
      expense("2026-12-15", 3980, "hospital"),
    ]);

    expect(highlight).toEqual({
      kind,
      group: "milestone",
      recordTypes: ["expense"],
      recordedAt: new Date("2026-11-20T00:00:00Z"),
      text: "前回ごはんを買ってから、32日たちました。",
      chart: {
        type: "progress",
        startLabel: "11月20日",
        currentLabel: "きょう",
        endLabel: "いつも 48日",
        progress: 32 / 48,
      },
    });
  });

  it("ふだんの間隔の、前後 3 分の 1 のあいだだけ出し、間隔を過ぎたら文だけにする", () => {
    // 31 日・48 日・49 日・64 日・65 日
    expect(find(kind, purchases, "2026-12-21")).toBe(undefined);
    expect(find(kind, purchases, "2027-01-07")).toMatchObject({
      text: "前回ごはんを買ってから、48日たちました。",
      chart: { progress: 1 },
    });
    expect(find(kind, purchases, "2027-01-08")).toMatchObject({
      text: "前回ごはんを買ってから、49日たちました。",
      chart: null,
    });
    expect(find(kind, purchases, "2027-01-23")).toBeDefined();
    expect(find(kind, purchases, "2027-01-24")).toBe(undefined);
  });

  it("ごはんを買った日が 3 日に満たなければ出さない", () => {
    expect(
      find(kind, [purchases[0], purchases[2], expense("2026-11-20", 1000)]),
    ).toBe(undefined);
  });
});
