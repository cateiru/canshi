import {
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { daysInPeriod, recentPeriod } from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount, formatMonthDay } from "../../labels";
import { NEW_FOOD_PRODUCT_DAYS, type NewFoodProduct } from "../../sources";

/** はじめての商品をあげ始めた */
const newFoodProduct: HighlightCard<NewFoodProduct> = {
  kind: "feedingNewFoodProduct",
  group: "difference",
  recordTypes: ["feeding"],
  evaluate({ name, startedAt }, { today }) {
    const startDay = getNaiveLocalDateParts(startedAt);
    const period = recentPeriod(today, NEW_FOOD_PRODUCT_DAYS);
    return {
      recordedAt: startedAt,
      topic: name,
      // 始めた日を 1 日目と数える
      text: `「${name}」を始めて${formatCount(diffDays(today, startDay) + 1, "日")}です。`,
      chart: {
        type: "day",
        days: daysInPeriod(period).map((day) => ({
          date: localDateKey(day),
          isMarked: compareLocalDate(day, startDay) >= 0,
        })),
        startLabel: formatMonthDay(period.from),
        endLabel: "きょう",
        markedLabel: null,
      },
    };
  },
};

/** ごはんのハイライトのうち、あげている商品から決めるもの */
export const FEEDING_FOOD_PRODUCT_HIGHLIGHTS =
  defineHighlightSet<NewFoodProduct>(
    // いくつもあるときは、いちばん新しく始めたものを伝える
    ({ newFoodProducts }) => listStartedProducts(newFoodProducts)[0] ?? null,
    [newFoodProduct],
  );

/** 最近あげ始めた商品。ごはんの記録を始めた日の商品は、その前からあげていたかもしれないため除く */
export function listStartedProducts(
  products: readonly NewFoodProduct[],
): NewFoodProduct[] {
  return products.filter(
    ({ startedAt, feedingSince }) =>
      compareLocalDate(
        getNaiveLocalDateParts(startedAt),
        getNaiveLocalDateParts(feedingSince),
      ) > 0,
  );
}
