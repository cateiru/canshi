import type { FoodProduct } from "@/db/schema";
import { trimFloatError } from "@/domain/feeding-records/approximateAmounts";
import {
  NUTRITION_TYPE_LABEL,
  TEXTURE_TYPE_LABEL,
} from "@/domain/food-products/labels";
import { addDays } from "@/domain/notifications/rules/localDate";
import { findSingleTop, isInPeriod, recentPeriod } from "../../calculations";
import type { HighlightRankingChart } from "../../charts";
import {
  defineHighlightSet,
  type HighlightCard,
  type HighlightContent,
} from "../../definition";
import { formatCount } from "../../labels";
import type {
  HighlightFeedingItem,
  HighlightFeedingRecord,
} from "../../sources";
import {
  calorieShareChart,
  describeCalorieShare,
  toCalorieShares,
} from "./calorieShares";
import { formatKcal, groupKnownDays, latestOf } from "./dailyTotals";

/** 傾向を決めるのに使う日数 */
const TREND_DAYS = 30;
/** 順位に並べる商品の数 */
const RANKED_PRODUCT_COUNT = 3;

type FoodTrendInput = {
  /** カロリーのわかる日の明細。基準量のない記録がある日は、日ごと除く */
  items: readonly HighlightFeedingItem[];
  /** `items` の記録のうち、いちばん新しいものの日時 */
  latestAt: Date;
  /** 商品ごとの、1 日あたりのカロリー */
  calorieRanking: readonly RankedProduct[] | null;
  /** 商品ごとの、食べた回数。量はいらないため、基準量のない記録も数える */
  countRanking: readonly RankedProduct[] | null;
  /** すべての記録のうち、いちばん新しいものの日時 */
  latestRecordedAt: Date;
};

type RankedProduct = { name: string; value: number };

/** 文の中での呼び方 */
const TEXTURE_NAME: Record<FoodProduct["textureType"], string> = {
  dry: "ドライフード",
  wet: "ウェットフード",
  soup: "スープ",
};

/** ドライ・ウェット・スープの割合 */
const textureShare: HighlightCard<FoodTrendInput> = {
  kind: "feedingTextureShare",
  group: "habit",
  recordTypes: ["feeding"],
  evaluate: (input) =>
    evaluateShare(
      input,
      ({ textureType }) => textureType,
      TEXTURE_NAME,
      TEXTURE_TYPE_LABEL,
    ),
};

/** 総合栄養食と一般食の割合 */
const nutritionShare: HighlightCard<FoodTrendInput> = {
  kind: "feedingNutritionShare",
  group: "habit",
  recordTypes: ["feeding"],
  evaluate: (input) =>
    evaluateShare(
      input,
      ({ nutritionType }) => nutritionType,
      NUTRITION_TYPE_LABEL,
      NUTRITION_TYPE_LABEL,
    ),
};

/** カロリーがいちばん多い商品 */
const topCalorieProduct: HighlightCard<FoodTrendInput> = {
  kind: "feedingTopCalorieProduct",
  group: "habit",
  recordTypes: ["feeding"],
  evaluate({ calorieRanking, latestAt }) {
    return (
      calorieRanking && {
        recordedAt: latestAt,
        text: `カロリーがいちばん多いのは「${calorieRanking[0].name}」です。`,
        chart: rankingChart(calorieRanking, formatKcal),
      }
    );
  },
};

/** 食べた回数がいちばん多い商品 */
const mostEatenProduct: HighlightCard<FoodTrendInput> = {
  kind: "feedingMostEatenProduct",
  group: "habit",
  recordTypes: ["feeding"],
  evaluate({ calorieRanking, countRanking, latestRecordedAt }) {
    // カロリーのカードと同じ商品なら、似た 2 枚が並ぶため、カロリーのほうだけを出す
    if (!countRanking || countRanking[0].name === calorieRanking?.[0].name) {
      return null;
    }
    return {
      recordedAt: latestRecordedAt,
      text: `よく食べているのは「${countRanking[0].name}」です。`,
      chart: rankingChart(countRanking, (count) => formatCount(count, "回")),
    };
  },
};

/** ごはんのハイライトのうち、30 日にあげた商品の傾向から決めるもの */
export const FEEDING_FOOD_TREND_HIGHLIGHTS = defineHighlightSet<FoodTrendInput>(
  ({ feedingRecords }, { today }) => {
    const period = recentPeriod(addDays(today, -1), TREND_DAYS);
    const records = feedingRecords.filter(({ occurredAt }) =>
      isInPeriod(occurredAt, period),
    );
    if (records.length === 0) {
      return null;
    }
    const knownDays = groupKnownDays(records);
    const knownRecords = [...knownDays.values()].flat();
    const items = knownRecords.flatMap((record) => record.items);
    return {
      items,
      latestAt: latestOf(knownRecords.map(({ occurredAt }) => occurredAt)),
      calorieRanking: rankProducts(
        items.map(({ foodProductName, estimatedKcal }) => ({
          name: foodProductName,
          value: estimatedKcal ?? 0,
        })),
        knownDays.size,
      ),
      countRanking: rankProducts(
        records.flatMap((record) =>
          eatenProductNames(record).map((name) => ({ name, value: 1 })),
        ),
      ),
      latestRecordedAt: latestOf(records.map(({ occurredAt }) => occurredAt)),
    };
  },
  [textureShare, nutritionShare, topCalorieProduct, mostEatenProduct],
);

/** 種類（または区分）ごとのカロリーの割合。2 つ以上の種類がなければ出さない */
function evaluateShare<Key extends string>(
  { items, latestAt }: FoodTrendInput,
  keyOf: (item: HighlightFeedingItem) => Key,
  names: Record<Key, string>,
  labels: Record<Key, string>,
): HighlightContent | null {
  const shares = toCalorieShares(
    items.map((item) => ({ key: keyOf(item), kcal: item.estimatedKcal ?? 0 })),
  );
  if (!shares) {
    return null;
  }
  const [top] = shares;
  return {
    recordedAt: latestAt,
    text: describeCalorieShare(top.percent, names[top.key]),
    chart: calorieShareChart(shares, top, (key) => labels[key]),
  };
}

/**
 * 1 回のごはんで食べた商品の名前。同じ商品が 2 つあっても 1 回と数え、すべて残した商品は、食べていないため
 * 含めない。量がわからない商品は、食べたとみなす
 */
function eatenProductNames({ items }: HighlightFeedingRecord): string[] {
  return [
    ...new Set(
      items
        .filter(({ estimatedIntakeG }) => estimatedIntakeG !== 0)
        .map(({ foodProductName }) => foodProductName),
    ),
  ];
}

/**
 * 商品ごとに足して `days` で割り、表示する整数の大きい順に並べる。画面で見分けられるのは名前だけなので、同じ名前の商品は
 * 1 つにまとめる。0 になる商品を除いて 2 つに満たないときと、1 位が 1 つに決まらないときは null
 */
function rankProducts(
  parts: readonly RankedProduct[],
  days = 1,
): readonly RankedProduct[] | null {
  const valueByName = new Map<string, number>();
  for (const { name, value } of parts) {
    valueByName.set(name, (valueByName.get(name) ?? 0) + value);
  }
  const products = [...valueByName]
    .map(([name, value]) => ({
      name,
      value: Math.round(trimFloatError(value / days)),
    }))
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value);
  return products.length < 2 || !findSingleTop(products, ({ value }) => value)
    ? null
    : products;
}

function rankingChart(
  products: readonly RankedProduct[],
  format: (value: number) => string,
): HighlightRankingChart {
  return {
    type: "ranking",
    items: products
      .slice(0, RANKED_PRODUCT_COUNT)
      .map(({ name, value }, index) => ({
        label: name,
        value,
        valueText: format(value),
        isEmphasized: index === 0,
      })),
  };
}
