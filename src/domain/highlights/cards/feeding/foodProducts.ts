import {
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { daysInPeriod, recentPeriod } from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount, formatMonthDay } from "../../labels";
import { NEW_FOOD_PRODUCT_DAYS, type NewFoodProduct } from "../../sources";

/** 続けているとみなす日数。きょうを含む。1 日おきにあげる商品や、記録を忘れた日があっても、やめたとみなさない */
const CONTINUED_DAYS = 3;

/** はじめての商品をあげ始めて、続けている */
const newFoodProduct: HighlightCard<NewFoodProduct> = {
  kind: "feedingNewFoodProduct",
  group: "difference",
  recordTypes: ["feeding"],
  evaluate({ name, startedAt, fedDates }, { today }) {
    const startDay = getNaiveLocalDateParts(startedAt);
    const period = recentPeriod(today, NEW_FOOD_PRODUCT_DAYS);
    return {
      recordedAt: startedAt,
      topic: name,
      // 始めた日を 1 日目と数える
      text: `「${name}」を始めて${formatCount(diffDays(today, startDay) + 1, "日")}です。`,
      chart: {
        type: "day",
        days: daysInPeriod(period).map((day) => {
          const date = localDateKey(day);
          return { date, isMarked: fedDates.includes(date) };
        }),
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
    // いくつもあるときは、続けているもののうち、いちばん新しく始めたものを伝える
    ({ newFoodProducts }, { today }) =>
      listStartedProducts(newFoodProducts).find((product) =>
        isContinued(product, today),
      ) ?? null,
    [newFoodProduct],
  );

/** 一度試しただけの商品や、やめた商品を、続けているように伝えないため、最近の日に記録があるかを見る */
function isContinued({ fedDates }: NewFoodProduct, today: LocalDate): boolean {
  return daysInPeriod(recentPeriod(today, CONTINUED_DAYS)).some((day) =>
    fedDates.includes(localDateKey(day)),
  );
}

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
