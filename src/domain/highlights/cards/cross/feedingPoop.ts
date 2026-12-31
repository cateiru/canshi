import type { PoopRecord } from "@/db/schema";
import {
  addDays,
  compareLocalDate,
  getNaiveLocalDateParts,
} from "@/domain/notifications/rules/localDate";
import {
  CONSISTENCY_LABEL,
  CONSISTENCY_ORDER,
} from "@/domain/poop-records/labels";
import { pairComparisonChart } from "../../bars";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount } from "../../labels";
import type { HighlightPoopRecord, NewFoodProduct } from "../../sources";
import { listStartedProducts } from "../feeding/foodProducts";

/** 商品を始める前の、比べる日数。始めた後は、`NEW_FOOD_PRODUCT_DAYS` で同じ日数までになる */
const DAYS_BEFORE = 14;
/** 違いを伝えるのに要る、回数の差 */
const MIN_COUNT_DIFFERENCE = 2;

type Consistency = PoopRecord["consistency"];

type FeedingPoopInput = {
  /** 最近あげ始めた商品。新しく始めた順 */
  products: readonly NewFoodProduct[];
  /** 古い順で、1 つ以上ある */
  poopRecords: readonly HighlightPoopRecord[];
};

/** 商品を始める前と後で、いちばん増えた状態 */
type ConsistencyIncrease = {
  consistency: Consistency;
  count: number;
  countBefore: number;
  /** この状態の、いちばん新しい記録の日時 */
  latestAt: Date;
};

/** はじめての商品をあげ始めてから、「ふつう」以外のうんちが増えた */
const newProductConsistency: HighlightCard<FeedingPoopInput> = {
  kind: "feedingPoopNewProductConsistency",
  group: "attention",
  recordTypes: ["feeding", "poop"],
  evaluate({ products, poopRecords }) {
    for (const { name, startedAt } of products) {
      const increase = findIncrease(poopRecords, startedAt);
      if (increase) {
        const { consistency, count, countBefore, latestAt } = increase;
        return {
          recordedAt: latestAt,
          hides: [
            { kind: "feedingNewFoodProduct", topic: name },
            { kind: "poopConsistencyWeekChanged", topic: consistency },
          ],
          text: `「${name}」を始めてから、「${CONSISTENCY_LABEL[consistency]}」${consistency === "liquid" ? "のうんち" : "うんち"}が${formatCount(count, "回")}ありました。`,
          chart: pairComparisonChart(
            ["始めた後", count],
            ["始める前", countBefore],
            (value) => formatCount(value, "回"),
          ),
        };
      }
    }
    return null;
  },
};

/** ごはんとうんちをまたぐハイライト */
export const FEEDING_POOP_HIGHLIGHTS = defineHighlightSet<FeedingPoopInput>(
  ({ newFoodProducts, poopRecords }) => {
    const products = listStartedProducts(newFoodProducts);
    return products.length > 0 && poopRecords.length > 0
      ? { products, poopRecords }
      : null;
  },
  [newProductConsistency],
);

/**
 * `startedAt` の前の 14 日より、後のほうが多い状態。始めた後の日数のほうが短くても、増えていれば伝える。
 * 前の 14 日の途中からうんちの記録を始めたときは、少なかったのか、まだ記録していなかったのかがわからないため null
 */
function findIncrease(
  records: readonly HighlightPoopRecord[],
  startedAt: Date,
): ConsistencyIncrease | null {
  const from = addDays(getNaiveLocalDateParts(startedAt), -DAYS_BEFORE);
  const days = records.map(({ occurredAt }) =>
    getNaiveLocalDateParts(occurredAt),
  );
  if (compareLocalDate(days[0], from) > 0) {
    return null;
  }
  const before = records.filter(
    ({ occurredAt }, index) =>
      compareLocalDate(days[index], from) >= 0 && occurredAt < startedAt,
  );
  const after = records.filter(({ occurredAt }) => occurredAt >= startedAt);
  const [increase] = CONSISTENCY_ORDER.filter((state) => state !== "normal")
    .flatMap((state) => {
      const isSame = ({ consistency }: HighlightPoopRecord) =>
        consistency === state;
      const count = after.filter(isSame).length;
      const countBefore = before.filter(isSame).length;
      const latest = after.findLast(isSame);
      return latest && count - countBefore >= MIN_COUNT_DIFFERENCE
        ? {
            consistency: state,
            count,
            countBefore,
            latestAt: latest.occurredAt,
          }
        : [];
    })
    .sort((a, b) => b.count - b.countBefore - (a.count - a.countBefore));
  return increase ?? null;
}
