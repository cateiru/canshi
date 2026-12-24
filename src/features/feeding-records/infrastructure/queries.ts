import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import { type DateRange, withinDateRange } from "@/db/dateRange";
import {
  catIdsTable,
  countRecords,
  type RecordPageRequest,
  selectRecordPages,
} from "@/db/recordPages";
import {
  cats,
  type FeedingMode,
  type FeedingRecord,
  type FeedingRecordItem,
  type FoodAmountUnit,
  feedingRecordItems,
  feedingRecords,
  foodProducts,
  type GivenAmountLevel,
  type LeftoverLevel,
} from "@/db/schema";

export type FeedingRecordItemWithProduct = {
  id: string;
  foodProductId: string;
  foodProductName: string;
  /**
   * 商品の量の単位（g・ml）。量・推定摂取量はこの単位の値。記録には写さず商品の今の単位を読む
   * （`src/db/README.md` の「ごはん記録」）
   */
  amountUnit: FoodAmountUnit;
  /** 量った量（商品の単位。g か ml）。あいまいモードの記録では null */
  givenAmountG: number | null;
  leftoverAmountG: number | null;
  /** 推定値。基準量のないあいまいモードの商品では null */
  estimatedIntakeG: number | null;
  estimatedKcal: number | null;
  /** 段階での量。厳格モードの記録では null */
  givenAmountLevel: GivenAmountLevel | null;
  leftoverLevel: LeftoverLevel | null;
  /** あいまいモードの基準量（商品の単位）。厳格モード・基準量のない商品では null */
  baseAmount: number | null;
};

export type FeedingRecordWithItems = {
  id: string;
  catId: string;
  occurredAt: Date;
  mode: FeedingMode;
  /** あいまいモードの増減率（%）。厳格モード・増減率を持つ前の記録では null */
  givenAmountRate: number | null;
  leftoverRate: number | null;
  memo: string | null;
  items: FeedingRecordItemWithProduct[];
};

/** 記録の ID → 明細（商品名を含む）。並び順のとおり。明細のない記録は含まない */
export async function listFeedingRecordItemsByRecordIds(
  recordIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, FeedingRecordItemWithProduct[]>> {
  const db = getDb(d1);
  const itemsByRecordId = new Map<string, FeedingRecordItemWithProduct[]>();
  // 一覧では猫の記録をすべて渡すため、記録の ID を D1 のバインドパラメーターの上限内に分割して引く。
  // 1 つの記録の明細は同じチャンクに収まるので、記録ごとの sortOrder の並びは保たれる
  for (const ids of chunkForBoundParameters(recordIds)) {
    const rows = await db
      .select({
        feedingRecordId: feedingRecordItems.feedingRecordId,
        item: {
          id: feedingRecordItems.id,
          foodProductId: feedingRecordItems.foodProductId,
          foodProductName: foodProducts.name,
          amountUnit: foodProducts.amountUnit,
          givenAmountG: feedingRecordItems.givenAmountG,
          leftoverAmountG: feedingRecordItems.leftoverAmountG,
          estimatedIntakeG: feedingRecordItems.estimatedIntakeG,
          estimatedKcal: feedingRecordItems.estimatedKcal,
          givenAmountLevel: feedingRecordItems.givenAmountLevel,
          leftoverLevel: feedingRecordItems.leftoverLevel,
          baseAmount: feedingRecordItems.baseAmount,
        },
      })
      .from(feedingRecordItems)
      .innerJoin(
        foodProducts,
        eq(feedingRecordItems.foodProductId, foodProducts.id),
      )
      .where(inArray(feedingRecordItems.feedingRecordId, ids))
      .orderBy(feedingRecordItems.sortOrder);
    for (const { feedingRecordId, item } of rows) {
      const items = itemsByRecordId.get(feedingRecordId) ?? [];
      items.push(item);
      itemsByRecordId.set(feedingRecordId, items);
    }
  }
  return itemsByRecordId;
}

async function attachItems(
  headers: Omit<FeedingRecordWithItems, "items">[],
): Promise<FeedingRecordWithItems[]> {
  const itemsByRecordId = await listFeedingRecordItemsByRecordIds(
    headers.map((header) => header.id),
  );
  return headers.map((header) => ({
    ...header,
    items: itemsByRecordId.get(header.id) ?? [],
  }));
}

export async function listFeedingRecords(
  catId: string,
): Promise<FeedingRecordWithItems[]> {
  const db = getDb();
  const headers = await db
    .select({
      id: feedingRecords.id,
      catId: feedingRecords.catId,
      occurredAt: feedingRecords.occurredAt,
      mode: feedingRecords.mode,
      givenAmountRate: feedingRecords.givenAmountRate,
      leftoverRate: feedingRecords.leftoverRate,
      memo: feedingRecords.memo,
    })
    .from(feedingRecords)
    .where(
      and(eq(feedingRecords.catId, catId), isNull(feedingRecords.deletedAt)),
    )
    .orderBy(desc(feedingRecords.occurredAt));

  return attachItems(headers);
}

export async function getFeedingRecordById(
  id: string,
): Promise<FeedingRecordWithItems | null> {
  const db = getDb();
  const [header] = await db
    .select({
      id: feedingRecords.id,
      catId: feedingRecords.catId,
      occurredAt: feedingRecords.occurredAt,
      mode: feedingRecords.mode,
      givenAmountRate: feedingRecords.givenAmountRate,
      leftoverRate: feedingRecords.leftoverRate,
      memo: feedingRecords.memo,
    })
    .from(feedingRecords)
    .where(and(eq(feedingRecords.id, id), isNull(feedingRecords.deletedAt)))
    .limit(1);

  if (!header) {
    return null;
  }

  const [withItems] = await attachItems([header]);
  return withItems;
}

/** 記録フォームの初期選択に使う商品の数 */
const RECENT_FOOD_PRODUCTS = 5;

/** 直近の明細が同じ商品に偏っていても `RECENT_FOOD_PRODUCTS` 件の商品を拾えるように見る、明細の数 */
const RECENT_ITEMS_SCANNED = RECENT_FOOD_PRODUCTS * 10;

/**
 * 記録フォームの初期選択に使うため、猫に最近与えた商品の ID を、猫ごとに新しい順・重複なしで返す。
 * 記録フォームの選択肢と揃えるため、猫の家の商品に限り、保管庫の商品は除く。
 * 記録のない猫は含まない
 */
export async function listRecentlyUsedFoodProductIds(
  catIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, string[]>> {
  const db = getDb(d1);
  const recentItems = alias(feedingRecordItems, "recent_items");
  const recentRecords = alias(feedingRecords, "recent_records");
  const recentItemIds = db
    .select({ id: recentItems.id })
    .from(recentRecords)
    .innerJoin(recentItems, eq(recentItems.feedingRecordId, recentRecords.id))
    .innerJoin(cats, eq(cats.id, recentRecords.catId))
    .innerJoin(
      foodProducts,
      and(
        eq(foodProducts.id, recentItems.foodProductId),
        eq(foodProducts.householdId, cats.householdId),
      ),
    )
    .where(
      and(
        sql`${recentRecords.catId} = cat_ids.value`,
        isNull(recentRecords.deletedAt),
        isNull(foodProducts.archivedAt),
      ),
    )
    .orderBy(desc(recentRecords.occurredAt))
    .limit(RECENT_ITEMS_SCANNED);
  const rows = await db
    .select({
      catId: feedingRecords.catId,
      foodProductId: feedingRecordItems.foodProductId,
    })
    .from(catIdsTable(catIds))
    .innerJoin(
      feedingRecordItems,
      inArray(feedingRecordItems.id, recentItemIds),
    )
    .innerJoin(
      feedingRecords,
      eq(feedingRecords.id, feedingRecordItems.feedingRecordId),
    )
    .orderBy(
      desc(feedingRecords.occurredAt),
      asc(feedingRecordItems.sortOrder),
    );

  const idsByCatId = new Map<string, string[]>();
  for (const { catId, foodProductId } of rows) {
    const ids = idsByCatId.get(catId) ?? [];
    if (ids.length < RECENT_FOOD_PRODUCTS && !ids.includes(foodProductId)) {
      ids.push(foodProductId);
    }
    idsByCatId.set(catId, ids);
  }
  return idsByCatId;
}

/**
 * 複数の猫のごはんの記録（明細を含まない行）を、猫ごとに 1 ページずつ、新しい順に読む
 * （猫を参照できるかは呼び出し元で確かめる）
 */
export function listFeedingRecordPages(
  catIds: readonly string[],
  page: RecordPageRequest,
  d1?: D1Database,
) {
  return selectRecordPages(getDb(d1), feedingRecords, catIds, page);
}

/** 複数の猫のごはんの記録の件数 */
export function countFeedingRecords(
  catIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, number>> {
  return countRecords(getDb(d1), feedingRecords, catIds);
}

/** グラフの 1 件分。推定値を足すのに使う項目だけを持つ */
export type FeedingEstimateRecord = {
  occurredAt: Date;
  items: Pick<
    FeedingRecordItemWithProduct,
    "amountUnit" | "estimatedIntakeG" | "estimatedKcal"
  >[];
};

/** 猫の ID → 期間内のごはんの記録の推定値。グラフの集計に使う。記録のない猫は含まない */
export async function listFeedingEstimates(
  catIds: readonly string[],
  range: DateRange,
  d1?: D1Database,
): Promise<Map<string, FeedingEstimateRecord[]>> {
  const rows = await getDb(d1)
    .select({
      recordId: feedingRecords.id,
      catId: feedingRecords.catId,
      occurredAt: feedingRecords.occurredAt,
      item: {
        amountUnit: foodProducts.amountUnit,
        estimatedIntakeG: feedingRecordItems.estimatedIntakeG,
        estimatedKcal: feedingRecordItems.estimatedKcal,
      },
    })
    .from(catIdsTable(catIds))
    .innerJoin(feedingRecords, sql`${feedingRecords.catId} = cat_ids.value`)
    .innerJoin(
      feedingRecordItems,
      eq(feedingRecordItems.feedingRecordId, feedingRecords.id),
    )
    .innerJoin(
      foodProducts,
      eq(foodProducts.id, feedingRecordItems.foodProductId),
    )
    .where(
      and(
        isNull(feedingRecords.deletedAt),
        withinDateRange(feedingRecords.occurredAt, range),
      ),
    );

  const byCatId = new Map<string, Map<string, FeedingEstimateRecord>>();
  for (const { recordId, catId, occurredAt, item } of rows) {
    const records = byCatId.get(catId) ?? new Map();
    byCatId.set(catId, records);
    const record = records.get(recordId) ?? { occurredAt, items: [] };
    records.set(recordId, record);
    record.items.push(item);
  }
  return new Map(
    [...byCatId].map(([catId, records]) => [catId, [...records.values()]]),
  );
}

/** 猫のごはんの記録（明細を含まない行）を ID で 1 件読む。別の猫の記録・見つからなければ null */
export async function getFeedingRecordRowForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<FeedingRecord | null> {
  const [record] = await getDb(d1)
    .select()
    .from(feedingRecords)
    .where(
      and(
        eq(feedingRecords.id, id),
        eq(feedingRecords.catId, catId),
        isNull(feedingRecords.deletedAt),
      ),
    )
    .limit(1);
  return record ?? null;
}

/** ごはんの記録の明細（商品名・画像を含まない行）。並び順のとおり */
export async function listFeedingRecordItemRows(
  feedingRecordId: string,
  d1?: D1Database,
): Promise<FeedingRecordItem[]> {
  return getDb(d1)
    .select()
    .from(feedingRecordItems)
    .where(eq(feedingRecordItems.feedingRecordId, feedingRecordId))
    .orderBy(asc(feedingRecordItems.sortOrder));
}
