import {
  and,
  asc,
  count,
  desc,
  eq,
  isNull,
  max,
  min,
  notExists,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { withinDateRange } from "@/db/dateRange";
import { catIdsTable, groupByOwner } from "@/db/recordPages";
import {
  cats,
  feedingRecordItems,
  feedingRecords as feedingRecordsTable,
  feedingSchedules as feedingSchedulesTable,
  foodProducts,
} from "@/db/schema";
import { leftoverAmountOf } from "@/domain/feeding-records/approximateAmounts";
import { recentMonths } from "@/domain/highlights/calculations";
import {
  FEEDING_MONTHS,
  FEEDING_RECORD_DAYS,
  NEW_FOOD_PRODUCT_DAYS,
} from "@/domain/highlights/sources";
import {
  getNaiveLocalDateParts,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import {
  FEEDING_ESTIMATE_COLUMNS,
  feedingItemsQuery,
  groupFeedingItems,
} from "@/infrastructure/feeding-records/queries";
import { type HighlightSourceContext, highlightSource } from "../source";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** きょうまでの `days` 日間 */
const recentDays = (days: number, { until }: HighlightSourceContext) => ({
  from: new Date(until.getTime() - days * MS_PER_DAY),
  until,
});

/** きょうまでの、最近のごはんの記録。毎日増えるため、カードに要る日数だけを読む */
export function feedingRecords(context: HighlightSourceContext) {
  const { db, catIds } = context;
  return highlightSource(
    feedingItemsQuery(db, catIds, recentDays(FEEDING_RECORD_DAYS, context), {
      ...FEEDING_ESTIMATE_COLUMNS,
      foodProductName: foodProducts.name,
      textureType: foodProducts.textureType,
      nutritionType: foodProducts.nutritionType,
      leftoverAmountG: feedingRecordItems.leftoverAmountG,
      baseAmount: feedingRecordItems.baseAmount,
      givenAmountLevel: feedingRecordItems.givenAmountLevel,
      leftoverLevel: feedingRecordItems.leftoverLevel,
      givenAmountRate: feedingRecordsTable.givenAmountRate,
      leftoverRate: feedingRecordsTable.leftoverRate,
    }),
    (rows) => {
      const recordsByCat = groupFeedingItems(
        rows.map(({ item, ...row }) => ({
          ...row,
          item: {
            amountUnit: item.amountUnit,
            estimatedIntakeG: item.estimatedIntakeG,
            estimatedKcal: item.estimatedKcal,
            foodProductName: item.foodProductName,
            textureType: item.textureType,
            nutritionType: item.nutritionType,
            leftoverAmount: leftoverAmountOf(item),
          },
        })),
      );
      return (catId) => recordsByCat.get(catId) ?? [];
    },
  );
}

/**
 * きのうまでの 1 年の、月ごとのカロリー。1 年分の明細を読み込まずに済むよう、日ごとの合計と月ごとの平均を
 * SQL で求める。合計が小さく見えないよう、推定値のない明細がある日は、日ごと除く（`toDailyTotals` と同じ）
 */
export function feedingMonths({ db, catIds, until }: HighlightSourceContext) {
  const today = new Date(until.getTime() - MS_PER_DAY);
  const yesterday = new Date(today.getTime() - MS_PER_DAY);
  const [firstMonth] = recentMonths(
    getNaiveLocalDateParts(yesterday),
    FEEDING_MONTHS,
  );
  const { occurredAt } = feedingRecordsTable;
  const days = db
    .select({
      catId: sql<string>`cat_ids.value`.as("cat_id"),
      month: sql<string>`strftime('%Y-%m', ${occurredAt}, 'unixepoch')`.as(
        "month",
      ),
      kcal: sql<number>`sum(${feedingRecordItems.estimatedKcal})`.as("kcal"),
      latestAt: sql<number>`max(${occurredAt})`.as("latest_at"),
    })
    .from(catIdsTable(catIds))
    .innerJoin(
      feedingRecordsTable,
      sql`${feedingRecordsTable.catId} = cat_ids.value`,
    )
    .innerJoin(
      feedingRecordItems,
      eq(feedingRecordItems.feedingRecordId, feedingRecordsTable.id),
    )
    .where(
      and(
        isNull(feedingRecordsTable.deletedAt),
        withinDateRange(occurredAt, {
          from: localDateToUtcMidnight(firstMonth),
          until: today,
        }),
      ),
    )
    // 日時は naive UTC の秒なので、割り算で日ごとに分けられる
    .groupBy(sql`cat_ids.value`, sql`${occurredAt} / ${sql.raw("86400")}`)
    .having(
      and(
        eq(count(), count(feedingRecordItems.estimatedIntakeG)),
        eq(count(), count(feedingRecordItems.estimatedKcal)),
      ),
    )
    .as("days");
  return highlightSource(
    db
      .select({
        ownerId: days.catId,
        record: {
          month: days.month,
          averageKcal: sql<number>`avg(${days.kcal})`.as("average_kcal"),
          dayCount: count().as("day_count"),
          latestAt: sql<Date>`${max(days.latestAt)}`
            .mapWith(occurredAt)
            .as("latest_record_at"),
        },
      })
      .from(days)
      .groupBy(sql`${days.catId}`, sql`${days.month}`),
    (rows) => {
      const monthsByCat = groupByOwner(rows);
      return (catId) => monthsByCat.get(catId) ?? [];
    },
  );
}

/** 猫のいる家の「ごはんの時間」 */
export function feedingSchedules({ db, catIds }: HighlightSourceContext) {
  return highlightSource(
    db
      .select({
        ownerId: sql<string>`cat_ids.value`,
        record: {
          time: feedingSchedulesTable.time,
          remindIfNotRecorded: feedingSchedulesTable.remindIfNotRecorded,
        },
      })
      .from(catIdsTable(catIds))
      .innerJoin(cats, sql`${cats.id} = cat_ids.value`)
      .innerJoin(
        feedingSchedulesTable,
        eq(feedingSchedulesTable.householdId, cats.householdId),
      ),
    (rows) => {
      const schedulesByCat = groupByOwner(rows);
      return (catId) => schedulesByCat.get(catId) ?? [];
    },
  );
}

/** きょうまでの 2 週間に、はじめて記録したごはん商品。新しく始めた順 */
export function newFoodProducts(context: HighlightSourceContext) {
  const { db, catIds } = context;
  const range = recentDays(NEW_FOOD_PRODUCT_DAYS, context);
  const earlierItems = alias(feedingRecordItems, "earlier_items");
  const earlierRecords = alias(feedingRecordsTable, "earlier_records");
  const firstRecords = alias(feedingRecordsTable, "first_records");
  // 前から記録している商品は 1 件目で見つかり、はじめての商品は記録が少ない。何年分もの猫の記録を
  // たどらずに済むよう、CROSS JOIN で、商品の明細から先に読ませる（SQLite は CROSS JOIN の順番を変えない）
  const isRecordedEarlier = db
    .select({ found: sql`1` })
    .from(earlierItems)
    .crossJoin(earlierRecords)
    .where(
      and(
        eq(earlierItems.foodProductId, foodProducts.id),
        eq(earlierRecords.id, earlierItems.feedingRecordId),
        sql`${earlierRecords.catId} = cat_ids.value`,
        isNull(earlierRecords.deletedAt),
        withinDateRange(earlierRecords.occurredAt, {
          from: null,
          until: range.from,
        }),
      ),
    );
  const feedingSince = db
    .select({ occurredAt: firstRecords.occurredAt })
    .from(firstRecords)
    .where(
      and(
        sql`${firstRecords.catId} = cat_ids.value`,
        isNull(firstRecords.deletedAt),
      ),
    )
    .orderBy(asc(firstRecords.occurredAt))
    .limit(1);
  const startedAt = min(feedingRecordsTable.occurredAt);
  return highlightSource(
    db
      .select({
        ownerId: sql<string>`cat_ids.value`,
        record: {
          name: foodProducts.name,
          startedAt: sql<Date>`${startedAt}`
            .mapWith(feedingRecordsTable.occurredAt)
            .as("started_at"),
          feedingSince: sql<Date>`${feedingSince}`
            .mapWith(firstRecords.occurredAt)
            .as("feeding_since"),
        },
      })
      .from(catIdsTable(catIds))
      .innerJoin(
        feedingRecordsTable,
        sql`${feedingRecordsTable.catId} = cat_ids.value`,
      )
      .innerJoin(
        feedingRecordItems,
        eq(feedingRecordItems.feedingRecordId, feedingRecordsTable.id),
      )
      .innerJoin(
        foodProducts,
        eq(foodProducts.id, feedingRecordItems.foodProductId),
      )
      .where(
        and(
          isNull(feedingRecordsTable.deletedAt),
          withinDateRange(feedingRecordsTable.occurredAt, range),
        ),
      )
      .groupBy(sql`cat_ids.value`, foodProducts.id)
      .having(notExists(isRecordedEarlier))
      .orderBy(desc(startedAt), asc(foodProducts.name)),
    (rows) => {
      const productsByCat = groupByOwner(rows);
      return (catId) => productsByCat.get(catId) ?? [];
    },
  );
}
