import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import {
  type FoodProduct,
  feedingPresetItems,
  feedingRecordItems,
  feedingRecords,
  foodProducts,
  householdMembers,
} from "@/db/schema";
import { mediaThumbnailUrl } from "@/features/media/domain/view";
import { listMediaAssetsByRecords } from "@/features/media/infrastructure/queries";
import { isArchivedFoodProduct } from "../domain/foodProduct";
import type { FoodProductUsage } from "../domain/labels";
import { FOOD_PRODUCT_MEDIA_TYPE } from "../domain/media";

/**
 * 家のごはん商品の一覧。新しく登録した順（ユーザーが家に所属していることは呼び出し元で確認する）。
 * 保管庫の商品は含まない
 */
export async function listFoodProducts(householdId: string, d1?: D1Database) {
  const db = getDb(d1);
  return db
    .select()
    .from(foodProducts)
    .where(
      and(
        eq(foodProducts.householdId, householdId),
        isNull(foodProducts.archivedAt),
      ),
    )
    .orderBy(desc(foodProducts.createdAt));
}

/**
 * ごはん記録の編集で選べる商品。家の商品（保管庫の商品を除く）に、記録がもともと使っている
 * 保管庫の商品（`recordFoodProductIds`）を足す。商品を保管庫に移した後も、過去の記録の量や日時を
 * 直して保存できるようにするため
 */
export async function listFoodProductsForRecordEdit(
  householdId: string,
  recordFoodProductIds: string[],
  d1?: D1Database,
) {
  const [active, used] = await Promise.all([
    listFoodProducts(householdId, d1),
    listFoodProductsByIds(householdId, [...new Set(recordFoodProductIds)], d1),
  ]);
  return [...active, ...used.filter(isArchivedFoodProduct)];
}

/**
 * 複数の家のごはん商品の一覧。新しく登録した順（ユーザーが家に所属していることは呼び出し元で確認する）。
 * 保管庫の商品は含まない
 */
export async function listFoodProductsByHouseholdIds(
  householdIds: string[],
  d1?: D1Database,
): Promise<FoodProduct[]> {
  const db = getDb(d1);
  const products: FoodProduct[] = [];
  // 家の ID は D1 のバインド上限に収まるよう分割し、まとめてから新しい順に並べる
  for (const ids of chunkForBoundParameters(householdIds)) {
    products.push(
      ...(await db
        .select()
        .from(foodProducts)
        .where(
          and(
            inArray(foodProducts.householdId, ids),
            isNull(foodProducts.archivedAt),
          ),
        )),
    );
  }
  return products.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

/**
 * ユーザーが所属する家のごはん商品の一覧。新しく登録した順。保管庫の商品は含まない。
 * 商品一覧・プリセットの登録画面で、家ごとにまとめて表示するために使う
 */
export async function listFoodProductsForUser(userId: string, d1?: D1Database) {
  const db = getDb(d1);
  const rows = await db
    .select({ foodProduct: foodProducts })
    .from(foodProducts)
    .innerJoin(
      householdMembers,
      eq(foodProducts.householdId, householdMembers.householdId),
    )
    .where(
      and(eq(householdMembers.userId, userId), isNull(foodProducts.archivedAt)),
    )
    .orderBy(desc(foodProducts.createdAt));
  return rows.map((row) => row.foodProduct);
}

/** ユーザーが所属する家の、保管庫にあるごはん商品の一覧。保管庫に移した新しい順 */
export async function listArchivedFoodProductsForUser(
  userId: string,
  d1?: D1Database,
) {
  const db = getDb(d1);
  const rows = await db
    .select({ foodProduct: foodProducts })
    .from(foodProducts)
    .innerJoin(
      householdMembers,
      eq(foodProducts.householdId, householdMembers.householdId),
    )
    .where(
      and(
        eq(householdMembers.userId, userId),
        isNotNull(foodProducts.archivedAt),
      ),
    )
    .orderBy(desc(foodProducts.archivedAt), desc(foodProducts.createdAt));
  return rows.map((row) => row.foodProduct);
}

/**
 * ユーザーが所属する家のごはん商品であれば返す。存在しない・別の家の商品なら null。
 * 保管庫の商品も返す（保管庫にあるかは `isArchivedFoodProduct` で確かめる）
 */
export async function getFoodProductForUser(
  userId: string,
  id: string,
  d1?: D1Database,
) {
  const db = getDb(d1);
  const [row] = await db
    .select({ foodProduct: foodProducts })
    .from(foodProducts)
    .innerJoin(
      householdMembers,
      eq(foodProducts.householdId, householdMembers.householdId),
    )
    .where(and(eq(foodProducts.id, id), eq(householdMembers.userId, userId)))
    .limit(1);
  return row?.foodProduct ?? null;
}

/**
 * 指定した ID のうち、ユーザーが所属する家のごはん商品だけを返す。保管庫の商品も返す
 */
export async function listFoodProductsByIdsForUser(
  userId: string,
  ids: readonly string[],
  d1?: D1Database,
): Promise<FoodProduct[]> {
  const db = getDb(d1);
  const products: FoodProduct[] = [];
  // ユーザーの比較値の分を 1 個予約し、ID は D1 のバインド上限に収まるよう分割する
  for (const chunk of chunkForBoundParameters([...new Set(ids)], 1)) {
    const rows = await db
      .select({ foodProduct: foodProducts })
      .from(foodProducts)
      .innerJoin(
        householdMembers,
        eq(foodProducts.householdId, householdMembers.householdId),
      )
      .where(
        and(
          eq(householdMembers.userId, userId),
          inArray(foodProducts.id, chunk),
        ),
      );
    products.push(...rows.map((row) => row.foodProduct));
  }
  return products;
}

/**
 * 共通のごはん商品の ID → それを追加した、ユーザーが所属する家のごはん商品。保管庫の商品も返す。
 * 同じ家に同じ共通のごはん商品は 1 件しか追加できない
 */
export async function listFoodProductsAddedFromCatalog(
  userId: string,
  catalogFoodProductIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, FoodProduct[]>> {
  const db = getDb(d1);
  const byCatalogId = new Map<string, FoodProduct[]>();
  // ユーザーの比較値の分を 1 個予約し、ID は D1 のバインド上限に収まるよう分割する
  for (const ids of chunkForBoundParameters(
    [...new Set(catalogFoodProductIds)],
    1,
  )) {
    const rows = await db
      .select({
        catalogId: sql<string>`${foodProducts.catalogFoodProductId}`,
        foodProduct: foodProducts,
      })
      .from(foodProducts)
      .innerJoin(
        householdMembers,
        eq(foodProducts.householdId, householdMembers.householdId),
      )
      .where(
        and(
          eq(householdMembers.userId, userId),
          inArray(foodProducts.catalogFoodProductId, ids),
        ),
      )
      .orderBy(desc(foodProducts.createdAt));
    for (const { catalogId, foodProduct } of rows) {
      byCatalogId.set(catalogId, [
        ...(byCatalogId.get(catalogId) ?? []),
        foodProduct,
      ]);
    }
  }
  return byCatalogId;
}

/**
 * 指定した ID のうち、家のごはん商品だけを返す。ごはん記録・プリセットの明細に、
 * 別の家の商品を指定されていないかを確かめるために使う。保管庫の商品も返す
 */
export async function listFoodProductsByIds(
  householdId: string,
  ids: string[],
  d1?: D1Database,
) {
  const db = getDb(d1);
  const rows: FoodProduct[] = [];
  // 家の比較値の分を 1 個予約し、ID は D1 のバインド上限に収まるよう分割する
  for (const chunk of chunkForBoundParameters(ids, 1)) {
    rows.push(
      ...(await db
        .select()
        .from(foodProducts)
        .where(
          and(
            eq(foodProducts.householdId, householdId),
            inArray(foodProducts.id, chunk),
          ),
        )),
    );
  }
  return rows;
}

/**
 * 商品 ID → 商品を使っているもの（ごはん記録・プリセット）。どちらにも使われていない商品は含まない。
 * 使われている商品は削除できない（明細から参照されたまま消すと外部キー制約で失敗する・壊れた参照が残る）ため、
 * 一覧で削除できるかを出し分けたり、削除の前に確かめたりするのに使う。
 * 両方に使われている商品は、ごはん記録に使われていることを返す
 */
export async function listFoodProductUsages(
  productIds: string[],
  d1?: D1Database,
): Promise<Map<string, FoodProductUsage>> {
  const usedIn = await listFoodProductUsedIn(productIds, d1);
  return new Map([...usedIn].map(([id, [usage]]) => [id, usage]));
}

/**
 * 商品 ID → 商品を使っているものすべて（ごはん記録が先）。どちらにも使われていない商品は含まない。
 * 使われている商品は削除できず、プリセットに使われている商品は保管庫にも移せない
 */
export async function listFoodProductUsedIn(
  productIds: string[],
  d1?: D1Database,
): Promise<Map<string, FoodProductUsage[]>> {
  const db = getDb(d1);
  const usedIn = new Map<string, FoodProductUsage[]>();
  for (const chunk of chunkForBoundParameters(productIds)) {
    const [recordRows, presetProductIds] = await Promise.all([
      db
        .selectDistinct({ foodProductId: feedingRecordItems.foodProductId })
        .from(feedingRecordItems)
        // 論理削除したごはん記録の明細は、商品の削除時にまとめて消すため「使っている」に数えない
        .innerJoin(
          feedingRecords,
          eq(feedingRecordItems.feedingRecordId, feedingRecords.id),
        )
        .where(
          and(
            inArray(feedingRecordItems.foodProductId, chunk),
            isNull(feedingRecords.deletedAt),
          ),
        ),
      listFoodProductIdsInPresets(chunk, d1),
    ]);
    for (const { foodProductId } of recordRows) {
      usedIn.set(foodProductId, ["feedingRecord"]);
    }
    for (const foodProductId of presetProductIds) {
      usedIn.set(foodProductId, [
        ...(usedIn.get(foodProductId) ?? []),
        "feedingPreset",
      ]);
    }
  }
  return usedIn;
}

/**
 * 指定した商品のうち、プリセットに使われている商品の ID。使われている商品は保管庫に移せないため、
 * 一覧で移せるかを出し分けるのに使う（`listFoodProductUsages` は、ごはん記録にも使われている商品では
 * プリセットに使われていることを返さない）
 */
export async function listFoodProductIdsInPresets(
  productIds: string[],
  d1?: D1Database,
): Promise<Set<string>> {
  const db = getDb(d1);
  const ids = new Set<string>();
  for (const chunk of chunkForBoundParameters(productIds)) {
    const rows = await db
      .selectDistinct({ foodProductId: feedingPresetItems.foodProductId })
      .from(feedingPresetItems)
      .where(inArray(feedingPresetItems.foodProductId, chunk));
    for (const { foodProductId } of rows) {
      ids.add(foodProductId);
    }
  }
  return ids;
}

/**
 * 商品 ID → 商品画像（サムネイル）の URL。画像のない商品は含まない。
 * ごはん記録フォーム・プリセットなど、商品を画像で識別したい画面に渡す
 */
export async function listFoodProductImageUrls(
  productIds: string[],
): Promise<Record<string, string>> {
  const assetsByProduct = await listMediaAssetsByRecords(
    FOOD_PRODUCT_MEDIA_TYPE,
    productIds,
  );
  const urls: Record<string, string> = {};
  for (const [productId, assets] of assetsByProduct) {
    const image = assets[0];
    if (image) {
      urls[productId] = mediaThumbnailUrl(image.id);
    }
  }
  return urls;
}
