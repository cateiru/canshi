import type {
  FeedingRecord,
  FeedingRecordItem,
  FoodProduct,
} from "@/db/schema";
import { isArchivedFoodProduct } from "@/domain/entity/foodProduct";
import {
  estimateApproximateIntake,
  roundEstimatedAmount,
} from "@/domain/feeding-records/approximateAmounts";
import {
  calculateEstimatedIntakeG,
  calculateEstimatedKcal,
} from "@/domain/feeding-records/calculations";
import type { FeedingRecordFormInput } from "@/domain/feeding-records/schema";
import { ARCHIVED_FOOD_PRODUCT_SELECTED_ERROR } from "@/domain/food-products/labels";
import { NOTIFY_TIMEZONE } from "@/domain/notifications/defaults";
import { getNaiveLocalNow } from "@/domain/notifications/rules/localDate";
import { combineDateTimeUtc } from "@/features/shared/datetime";

/**
 * ごはん記録（エンティティ）。猫（`catId`）に属し、明細（`FeedingRecordItem`）を持つ。
 * 明細の商品は、猫の家の商品に限る
 */
export type { FeedingRecord, FeedingRecordItem };

/** 明細の中身。ID・記録を除いたもの */
export type FeedingRecordItemContent = Pick<
  FeedingRecordItem,
  | "foodProductId"
  | "givenAmountG"
  | "leftoverAmountG"
  | "estimatedIntakeG"
  | "estimatedKcal"
  | "givenAmountLevel"
  | "leftoverLevel"
  | "baseAmount"
  | "sortOrder"
>;

/** 記録の中身。日時・入力方法・あいまいモードの増減率・備考と、並び順どおりの明細 */
export type FeedingRecordContent = Pick<
  FeedingRecord,
  "occurredAt" | "mode" | "givenAmountRate" | "leftoverRate" | "memo"
> & {
  items: FeedingRecordItemContent[];
};

/** 明細に選べるかの確認と、推定カロリーの計算に使う商品の項目 */
export type FeedingRecordFoodProduct = Pick<
  FoodProduct,
  "id" | "householdId" | "kcalPer100g" | "archivedAt"
>;

/** 入力が参照する商品の ID（重複を除く） */
export function feedingRecordFoodProductIds(
  input: FeedingRecordFormInput,
): string[] {
  return [...new Set(input.items.map((item) => item.foodProductId))];
}

/**
 * 入力から記録の中身を作る。明細の商品は、猫の家（`householdId`）の商品に限る。
 * `products` は入力が参照する商品（`feedingRecordFoodProductIds`）のうち、見つかったもの。
 * 保管庫の商品は選べない。ただし編集する記録がもともと使っている商品（`currentFoodProductIds`）は、
 * 保管庫に移した後も量や日時を直せるよう、そのまま残せる
 */
export function toFeedingRecordContent(
  input: FeedingRecordFormInput,
  products: FeedingRecordFoodProduct[],
  householdId: string | null,
  currentFoodProductIds: string[] = [],
): { error: string } | { content: FeedingRecordContent } {
  const foodProductIds = feedingRecordFoodProductIds(input);
  const productById = new Map(
    products
      .filter(
        (product) => householdId != null && product.householdId === householdId,
      )
      .map((product) => [product.id, product]),
  );

  if (productById.size !== foodProductIds.length) {
    return { error: "選択された商品が見つかりませんでした" };
  }
  if (
    products.some(
      (product) =>
        isArchivedFoodProduct(product) &&
        !currentFoodProductIds.includes(product.id),
    )
  ) {
    return { error: ARCHIVED_FOOD_PRODUCT_SELECTED_ERROR };
  }

  const occurredAt = combineDateTimeUtc(input.occurredDate, input.occurredTime);
  const memo = input.memo ?? null;

  const kcalPer100gOf = (foodProductId: string) =>
    // biome-ignore lint/style/noNonNullAssertion: 上の size チェックで全件存在を確認済み
    productById.get(foodProductId)!.kcalPer100g;

  // あいまいモードは量を段階で持つ。摂取量・カロリーは、基準量があるときだけ段階と増減率から計算する
  if (input.mode === "approximate") {
    const { givenAmountRate, leftoverRate } = input;
    const items = input.items.map((item, index) => {
      const intake =
        item.baseAmount == null
          ? null
          : estimateApproximateIntake(item.baseAmount, item, {
              givenAmountRate,
              leftoverRate,
            });
      return {
        foodProductId: item.foodProductId,
        givenAmountG: null,
        leftoverAmountG: null,
        estimatedIntakeG: intake == null ? null : roundEstimatedAmount(intake),
        // 少ない量でずれないよう、丸める前の摂取量から計算する
        estimatedKcal:
          intake == null
            ? null
            : calculateEstimatedKcal(intake, kcalPer100gOf(item.foodProductId)),
        givenAmountLevel: item.givenAmountLevel,
        leftoverLevel: item.leftoverLevel,
        baseAmount: item.baseAmount ?? null,
        sortOrder: index,
      };
    });
    return {
      content: {
        occurredAt,
        mode: input.mode,
        givenAmountRate,
        leftoverRate,
        memo,
        items,
      },
    };
  }

  const items = input.items.map((item, index) => {
    const estimatedIntakeG = calculateEstimatedIntakeG(
      item.givenAmountG,
      item.leftoverAmountG,
    );
    return {
      foodProductId: item.foodProductId,
      givenAmountG: item.givenAmountG,
      leftoverAmountG: item.leftoverAmountG,
      estimatedIntakeG,
      estimatedKcal: calculateEstimatedKcal(
        estimatedIntakeG,
        kcalPer100gOf(item.foodProductId),
      ),
      givenAmountLevel: null,
      leftoverLevel: null,
      baseAmount: null,
      sortOrder: index,
    };
  });
  return {
    content: {
      occurredAt,
      mode: input.mode,
      givenAmountRate: null,
      leftoverRate: null,
      memo,
      items,
    },
  };
}

/**
 * ごはんを記録したら、猫の家の未対応のごはんの時間の通知（時間のお知らせ・記録がないときの
 * リマインダー）はもう対応する必要がないため完了にする。通知は猫ごとではなく家に 1 件のため、
 * 家のどの猫を記録しても完了にする。
 *
 * 先の日時の記録はまだあげていないため完了にしない（通知の判定でも数えない）。
 * 発生日時は naive UTC のため、現在時刻もローカル時計の数字の naive UTC にして比べる
 * （`evaluateFeedingSchedule` と同じ）。
 * ごはんの時刻の前後の範囲では絞らない。リマインダーは次の時刻との中間に出ることもあるため、
 * それを見てから記録すると次の時刻の範囲に入り、応えた通知が残ってしまうため
 */
export function completesFeedingNotifications(
  occurredAt: Date,
  now: Date = new Date(),
): boolean {
  return (
    occurredAt.getTime() <= getNaiveLocalNow(now, NOTIFY_TIMEZONE).getTime()
  );
}
