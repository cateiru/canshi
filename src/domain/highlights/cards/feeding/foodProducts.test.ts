import { expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { FEEDING_FOOD_PRODUCT_HIGHLIGHTS } from "./foodProducts";

const FEEDING_SINCE = "2026-10-01T07:00:00Z";

/** `products` は、はじめて記録した日が新しい順 */
const evaluate = (
  today: string,
  products: [name: string, startedAt: string][],
  feedingSince = FEEDING_SINCE,
) =>
  evaluateHighlightSet(FEEDING_FOOD_PRODUCT_HIGHLIGHTS, {
    today,
    sources: {
      newFoodProducts: products.map(([name, startedAt]) => ({
        name,
        startedAt: new Date(startedAt),
        feedingSince: new Date(feedingSince),
      })),
    },
  });

const WET: [string, string] = [
  "ウェットフード まぐろ味",
  "2026-12-18T19:00:00Z",
];

it("始めた日を 1 日目と数え、始めた日からきょうまでに印を付ける", () => {
  const [highlight, ...others] = evaluate("2026-12-22", [WET]);

  expect(others).toEqual([]);
  expect(highlight).toMatchObject({
    kind: "feedingNewFoodProduct",
    group: "difference",
    recordTypes: ["feeding"],
    recordedAt: new Date(WET[1]),
    text: "「ウェットフード まぐろ味」を始めて5日です。",
    chart: {
      type: "day",
      startLabel: "12月9日",
      endLabel: "きょう",
      markedLabel: null,
    },
  });
  const days = highlight.chart?.type === "day" ? highlight.chart.days : [];
  expect(days.map(({ date }) => date)).toEqual(
    Array.from(
      { length: 14 },
      (_, index) => `2026-12-${String(9 + index).padStart(2, "0")}`,
    ),
  );
  expect(days.filter(({ isMarked }) => isMarked)[0].date).toBe("2026-12-18");
  expect(days.filter(({ isMarked }) => isMarked)).toHaveLength(5);
});

it("始めた日と、14 日目の数え方", () => {
  expect(evaluate("2026-12-18", [WET])[0].text).toContain("始めて1日です");
  expect(evaluate("2026-12-31", [WET])[0].text).toContain("始めて14日です");
});

it("はじめての商品がなければ出さず、いくつもあれば、いちばん新しいものだけを出す", () => {
  expect(evaluate("2026-12-22", [])).toEqual([]);
  expect(
    evaluate("2026-12-22", [["スープ", "2026-12-21T07:00:00Z"], WET]).map(
      ({ text }) => text,
    ),
  ).toEqual(["「スープ」を始めて2日です。"]);
});

it("ごはんの記録を始めた日の商品は、始めたとは言わない", () => {
  expect(evaluate("2026-12-22", [WET], "2026-12-18T07:00:00Z")).toEqual([]);
  expect(evaluate("2026-12-22", [WET], "2026-12-17T23:00:00Z")).toHaveLength(1);
});
