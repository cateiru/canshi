import { describe, expect, it } from "vitest";
import type { HighlightExpense } from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { expense } from "@/testing/highlights/expense";
import { EXPENSE_COMPARISON_HIGHLIGHTS } from "./comparisons";

const TODAY = "2026-12-22";

/** 支出の記録を、比べる月より前に始めていることにする */
const STARTED = expense("2025-11-30", 1);

const evaluate = (expenses: HighlightExpense[], today = TODAY) =>
  evaluateHighlightSet(EXPENSE_COMPARISON_HIGHLIGHTS, {
    today,
    sources: { expenses },
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, ...args: Parameters<typeof evaluate>) =>
  evaluate(...args).find((highlight) => highlight.kind === kind);

const textOf = (...args: Parameters<typeof find>) => find(...args)?.text;

it("記録がなければ、何も出さない", () => {
  expect(evaluate([])).toEqual([]);
});

describe("先月の同じ日までとの違い", () => {
  const kind = "expenseMonthDifference";

  it("きょうと同じ日までの合計を、横棒で比べる", () => {
    const highlight = find(kind, [
      STARTED,
      expense("2026-11-01", 6000),
      expense("2026-11-22", 200, "treat"),
      // 先月の、同じ日より後
      expense("2026-11-23", 9000),
      expense("2026-12-01", 1980),
      expense("2026-12-15", 2000, "hospital"),
    ]);

    expect(highlight).toEqual({
      kind,
      group: "difference",
      recordTypes: ["expense"],
      recordedAt: new Date("2026-12-15T00:00:00Z"),
      text: "今月は、先月の同じ日までより2,220円少なめです。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              {
                label: "12月",
                value: 3980,
                valueText: "3,980円",
                isEmphasized: true,
              },
              {
                label: "11月",
                value: 6200,
                valueText: "6,200円",
                isEmphasized: false,
              },
            ],
          },
        ],
        note: null,
      },
    });
  });

  it("差が 10% 以上のときだけ出す", () => {
    const text = (amountYen: number) =>
      textOf(kind, [
        STARTED,
        expense("2026-11-10", 1000),
        expense("2026-12-10", amountYen),
      ]);

    expect(text(1099)).toBe(undefined);
    expect(text(1100)).toBe("今月は、先月の同じ日までより100円多めです。");
    expect(text(901)).toBe(undefined);
    expect(text(900)).toBe("今月は、先月の同じ日までより100円少なめです。");
  });

  it("同じ日までの支出が、どちらの月にもあるときだけ出す", () => {
    const november = expense("2026-11-22", 1000);
    const december = expense("2026-12-22", 2000);

    expect(find(kind, [STARTED, november, december])).toBeDefined();
    expect(find(kind, [STARTED, november])).toBe(undefined);
    expect(find(kind, [STARTED, december])).toBe(undefined);
    expect(find(kind, [STARTED, expense("2026-11-23", 1000), december])).toBe(
      undefined,
    );
    // 0 円の支出は、ないものとして扱う
    expect(find(kind, [STARTED, november, expense("2026-12-22", 0)])).toBe(
      undefined,
    );
  });

  it("支出の記録を月の途中で始めたときは、その月とは比べない", () => {
    const december = expense("2026-12-10", 2000);

    expect(find(kind, [expense("2026-11-02", 1000), december])).toBe(undefined);
    expect(find(kind, [expense("2026-11-01", 1000), december])).toBeDefined();
    expect(
      find(kind, [
        expense("2026-10-31", 1000),
        expense("2026-11-02", 1000),
        december,
      ]),
    ).toBeDefined();
  });

  it("先月にきょうと同じ日がなければ、先月の終わりまでと比べる", () => {
    expect(
      textOf(
        kind,
        [
          STARTED,
          expense("2026-02-28", 1000),
          expense("2026-03-01", 500),
          expense("2026-03-31", 1000),
        ],
        "2026-03-31",
      ),
    ).toBe("今月は、先月の同じ日までより500円多めです。");
  });

  it("1 月は、前の年の 12 月と比べる", () => {
    const highlight = find(
      kind,
      [
        STARTED,
        // 1 年前の 1 月
        expense("2026-01-05", 9000),
        expense("2026-12-05", 1000),
        expense("2027-01-05", 3000),
      ],
      "2027-01-05",
    );

    expect(highlight).toMatchObject({
      text: "今月は、先月の同じ日までより2,000円多めです。",
      chart: { groups: [{ bars: [{ label: "1月" }, { label: "12月" }] }] },
    });
  });
});

describe("1 年前の同じ月との違い", () => {
  const kind = "expenseYearAgoDifference";

  it("きょうと同じ日までの合計を比べ、比べた期間を添える", () => {
    const highlight = find(kind, [
      STARTED,
      expense("2025-12-22", 2780),
      // 去年の、同じ日より後
      expense("2025-12-23", 5000),
      expense("2026-11-01", 6000),
      expense("2026-12-15", 3980),
    ]);

    expect(highlight).toMatchObject({
      group: "difference",
      recordTypes: ["expense"],
      recordedAt: new Date("2026-12-15T00:00:00Z"),
      text: "今月は、去年の12月より1,200円多めです。",
      chart: {
        type: "comparison",
        groups: [
          {
            bars: [
              { label: "ことし", valueText: "3,980円", isEmphasized: true },
              { label: "去年", valueText: "2,780円", isEmphasized: false },
            ],
          },
        ],
        note: "22日までの支出を比べています",
      },
    });
  });

  it("差が小さくても出し、同じ金額なら出さない", () => {
    const text = (amountYen: number) =>
      textOf(kind, [
        STARTED,
        expense("2025-12-10", 1000),
        expense("2026-12-10", amountYen),
      ]);

    expect(text(999)).toBe("今月は、去年の12月より1円少なめです。");
    expect(text(1000)).toBe(undefined);
  });

  it("支出の記録を、去年の同じ月の途中で始めたときは出さない", () => {
    const thisYear = expense("2026-12-10", 2000);

    expect(find(kind, [expense("2025-12-02", 1000), thisYear])).toBe(undefined);
    expect(find(kind, [expense("2025-12-01", 1000), thisYear])).toBeDefined();
  });
});

describe("先月との差がいちばん大きい分類", () => {
  const kind = "expenseCategoryDifference";

  it("差がいちばん大きい 1 つを伝える。先月にない分類は 0 円とする", () => {
    const highlight = find(kind, [
      STARTED,
      expense("2026-11-05", 3000),
      expense("2026-11-10", 1000, "treat"),
      // 先月の、同じ日より後
      expense("2026-11-23", 8000, "hospital"),
      expense("2026-12-05", 1000),
      expense("2026-12-06", 3000, "hospital"),
      expense("2026-12-07", 980, "hospital"),
      expense("2026-12-20", 1000, "treat"),
    ]);

    expect(highlight).toMatchObject({
      group: "difference",
      recordTypes: ["expense"],
      recordedAt: new Date("2026-12-20T00:00:00Z"),
      text: "「病院」の支出が、先月より3,980円増えました。",
      chart: {
        type: "comparison",
        groups: [
          {
            bars: [
              { label: "12月", valueText: "3,980円", isEmphasized: true },
              { label: "11月", valueText: "0円", isEmphasized: false },
            ],
          },
        ],
        note: "22日までの支出を比べています",
      },
    });
  });

  it("減ったほうが大きければ、減ったことを伝える", () => {
    expect(
      textOf(kind, [
        STARTED,
        expense("2026-11-05", 5000),
        expense("2026-12-05", 1000),
        expense("2026-12-05", 3999, "toy"),
      ]),
    ).toBe("「ご飯」の支出が、先月より4,000円減りました。");
  });

  it("どの分類も同じ金額なら出さない", () => {
    expect(
      find(kind, [
        STARTED,
        expense("2026-11-05", 5000),
        expense("2026-12-05", 5000),
      ]),
    ).toBe(undefined);
  });

  it("支出が、どちらかの月にしかなければ出さない", () => {
    expect(find(kind, [STARTED, expense("2026-11-05", 5000)])).toBe(undefined);
    expect(find(kind, [STARTED, expense("2026-12-05", 5000)])).toBe(undefined);
  });
});
