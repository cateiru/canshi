import { expect, it } from "vitest";
import {
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { daysInPeriod } from "../../calculations";
import { FEEDING_FOOD_PRODUCT_HIGHLIGHTS } from "./foodProducts";

type Product = [
  name: string,
  startedAt: string,
  /** 省略すると、始めた日からきょうまで毎日 */
  fedDates?: string[],
];

const FEEDING_SINCE = "2026-10-01T07:00:00Z";

/** `products` は、はじめて記録した日が新しい順 */
const evaluate = (
  today: string,
  products: Product[],
  feedingSince = FEEDING_SINCE,
) =>
  evaluateHighlightSet(FEEDING_FOOD_PRODUCT_HIGHLIGHTS, {
    today,
    sources: {
      newFoodProducts: products.map(([name, startedAt, fedDates]) => ({
        name,
        startedAt: new Date(startedAt),
        fedDates: fedDates ?? datesBetween(startedAt.slice(0, 10), today),
        feedingSince: new Date(feedingSince),
      })),
    },
  });

const datesBetween = (from: string, to: string) =>
  daysInPeriod({ from: parseDateOnly(from), to: parseDateOnly(to) }).map(
    localDateKey,
  );

const markedDatesOf = ([highlight]: ReturnType<typeof evaluate>) =>
  highlight.chart?.type === "day"
    ? highlight.chart.days
        .filter(({ isMarked }) => isMarked)
        .map(({ date }) => date)
    : [];

const WET: [name: string, startedAt: string] = [
  "ウェットフード まぐろ味",
  "2026-12-18T19:00:00Z",
];

it("始めた日を 1 日目と数え、14 日間の帯で伝える", () => {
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
    datesBetween("2026-12-09", "2026-12-22"),
  );
});

it("帯の印は、あげた日だけに付ける", () => {
  expect(markedDatesOf(evaluate("2026-12-22", [WET]))).toEqual(
    datesBetween("2026-12-18", "2026-12-22"),
  );
  const fedDates = ["2026-12-21", "2026-12-18", "2026-12-20"];
  expect(markedDatesOf(evaluate("2026-12-22", [[...WET, fedDates]]))).toEqual([
    "2026-12-18",
    "2026-12-20",
    "2026-12-21",
  ]);
});

it("きょうまでの 3 日に記録がなければ、続けていないとみなして出さない", () => {
  // 一度だけあげたとき
  const once: Product = [...WET, ["2026-12-18"]];
  expect(evaluate("2026-12-20", [once])).toHaveLength(1);
  expect(evaluate("2026-12-21", [once])).toEqual([]);

  // 続けた後にやめたとき。また始めれば、はじめての日からの日数で出す
  const stopped = datesBetween("2026-12-18", "2026-12-22");
  expect(evaluate("2026-12-24", [[...WET, stopped]])).toHaveLength(1);
  expect(evaluate("2026-12-25", [[...WET, stopped]])).toEqual([]);
  expect(
    evaluate("2026-12-25", [[...WET, [...stopped, "2026-12-25"]]])[0].text,
  ).toContain("始めて8日です");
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

it("新しく始めた商品をもうあげていなければ、その前に始めて続けている商品を伝える", () => {
  expect(
    evaluate("2026-12-22", [
      ["スープ", "2026-12-19T07:00:00Z", ["2026-12-19"]],
      WET,
    ]).map(({ text }) => text),
  ).toEqual(["「ウェットフード まぐろ味」を始めて5日です。"]);
});

it("ごはんの記録を始めた日の商品は、始めたとは言わない", () => {
  expect(evaluate("2026-12-22", [WET], "2026-12-18T07:00:00Z")).toEqual([]);
  expect(evaluate("2026-12-22", [WET], "2026-12-17T23:00:00Z")).toHaveLength(1);
});
