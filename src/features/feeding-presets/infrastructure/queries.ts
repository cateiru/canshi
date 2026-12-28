import { and, asc, eq, inArray } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import {
  type FeedingPreset,
  type FoodAmountUnit,
  feedingPresetItems,
  feedingPresets,
  foodProducts,
  type GivenAmountLevel,
  householdMembers,
} from "@/db/schema";

/** 新しく登録した順。登録日時は秒までのため、同じならいつも同じ順になるよう ID で決める */
function compareNewest(a: FeedingPreset, b: FeedingPreset): number {
  return (
    b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? -1 : 1)
  );
}

const COMPARE_FEEDING_PRESETS = {
  /** 画面で並べ替えた順。並べ替えた後に登録したものは先頭に、新しい順で並ぶ（家ごとに分けて使う） */
  arranged: (a: FeedingPreset, b: FeedingPreset) =>
    a.sortOrder - b.sortOrder || compareNewest(a, b),
  newest: compareNewest,
};

/**
 * 複数の家のプリセット（明細を含まない行）
 * （ユーザーが家に所属していることは呼び出し元で確認する）
 */
export async function listFeedingPresetsByHouseholdIds(
  householdIds: string[],
  order: keyof typeof COMPARE_FEEDING_PRESETS,
  d1: D1Database,
): Promise<FeedingPreset[]> {
  const db = getDb(d1);
  const presets: FeedingPreset[] = [];
  // 家の ID は D1 のバインド上限に収まるよう分割し、まとめてから並べる
  for (const ids of chunkForBoundParameters(householdIds)) {
    presets.push(
      ...(await db
        .select()
        .from(feedingPresets)
        .where(inArray(feedingPresets.householdId, ids))),
    );
  }
  return presets.sort(COMPARE_FEEDING_PRESETS[order]);
}

/** プリセットの明細と商品名（画像の URL は含めない） */
export type FeedingPresetItemSummary = {
  presetId: string;
  foodProductId: string;
  foodProductName: string;
  /** 商品の量の単位（g・ml）。与える量はこの単位の値 */
  amountUnit: FoodAmountUnit;
  givenAmountG: number | null;
  givenAmountLevel: GivenAmountLevel | null;
  /** あいまいモードの基準量（商品の単位） */
  baseAmount: number | null;
};

/** 複数のプリセットの明細。プリセットごとの並び順 */
export async function listFeedingPresetItemSummaries(
  presetIds: string[],
  d1: D1Database,
): Promise<FeedingPresetItemSummary[]> {
  const db = getDb(d1);
  const rows: FeedingPresetItemSummary[] = [];
  for (const ids of chunkForBoundParameters(presetIds)) {
    rows.push(
      ...(await db
        .select({
          presetId: feedingPresetItems.presetId,
          foodProductId: feedingPresetItems.foodProductId,
          foodProductName: foodProducts.name,
          amountUnit: foodProducts.amountUnit,
          givenAmountG: feedingPresetItems.givenAmountG,
          givenAmountLevel: feedingPresetItems.givenAmountLevel,
          baseAmount: feedingPresetItems.baseAmount,
        })
        .from(feedingPresetItems)
        .innerJoin(
          foodProducts,
          eq(feedingPresetItems.foodProductId, foodProducts.id),
        )
        .where(inArray(feedingPresetItems.presetId, ids))
        .orderBy(asc(feedingPresetItems.sortOrder))),
    );
  }
  return rows;
}

/**
 * ユーザーが所属する家のプリセットの行（明細を含まない）。存在しない・別の家のプリセットなら null
 */
export async function getFeedingPresetRowForUser(
  userId: string,
  id: string,
  d1: D1Database,
): Promise<FeedingPreset | null> {
  const [row] = await getDb(d1)
    .select({ preset: feedingPresets })
    .from(feedingPresets)
    .innerJoin(
      householdMembers,
      eq(feedingPresets.householdId, householdMembers.householdId),
    )
    .where(and(eq(feedingPresets.id, id), eq(householdMembers.userId, userId)))
    .limit(1);
  return row?.preset ?? null;
}
