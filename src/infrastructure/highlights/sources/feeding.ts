import { and, asc, desc, eq, isNull, min, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { type DateRange, withinDateRange } from "@/db/dateRange";
import { catIdsTable, groupByOwner } from "@/db/recordPages";
import {
  cats,
  feedingRecordItems,
  feedingRecords as feedingRecordsTable,
  feedingSchedules as feedingSchedulesTable,
  foodProducts,
} from "@/db/schema";
import { leftoverAmountOf } from "@/domain/feeding-records/approximateAmounts";
import {
  CALORIE_DAYS,
  FEEDING_RECORD_DAYS,
  NEW_FOOD_PRODUCT_DAYS,
} from "@/domain/highlights/sources";
import {
  FEEDING_ESTIMATE_COLUMNS,
  feedingItemsQuery,
  groupFeedingItems,
} from "@/infrastructure/feeding-records/queries";
import {
  dayColumns,
  dayGroup,
  isKnownDay,
  monthlyAverages,
  recentMonthsRange,
  secondsToDate,
} from "../monthlyAverages";
import {
  type HighlightSourceContext,
  highlightSource,
  recentDays,
} from "../source";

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

/** 日ごとのカロリーの文。推定値のない明細がある日は、日ごと除く（`toDailyTotals` と同じ） */
function calorieDays(context: HighlightSourceContext, range: DateRange) {
  const { occurredAt } = feedingRecordsTable;
  const { estimatedIntakeG, estimatedKcal } = feedingRecordItems;
  return context.db
    .select(dayColumns(occurredAt, estimatedKcal))
    .from(catIdsTable(context.catIds))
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
        withinDateRange(occurredAt, range),
      ),
    )
    .groupBy(...dayGroup(occurredAt))
    .having(and(isKnownDay(estimatedIntakeG), isKnownDay(estimatedKcal)))
    .as("days");
}

/** `feedingRecords` より前の、日ごとのカロリー。記録ではなく、日ごとに足したものだけを読む */
export function earlierCalorieDays(context: HighlightSourceContext) {
  const days = calorieDays(context, {
    from: recentDays(1 + CALORIE_DAYS, context).from,
    until: recentDays(FEEDING_RECORD_DAYS, context).from,
  });
  return highlightSource(
    context.db
      .select({
        ownerId: days.catId,
        record: {
          date: days.date,
          kcal: days.amount,
          latestAt: secondsToDate(days.latestAt).as("latest_record_at"),
        },
      })
      .from(days),
    (rows) => {
      const daysByCat = groupByOwner(rows);
      return (catId) => daysByCat.get(catId) ?? [];
    },
  );
}

/** きのうまでの 1 年の、月ごとのカロリー */
export function feedingMonths(context: HighlightSourceContext) {
  return monthlyAverages(
    context,
    calorieDays(context, recentMonthsRange(context)),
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
  const fedDates = sql`json_group_array(DISTINCT date(${feedingRecordsTable.occurredAt}, 'unixepoch'))`;
  return highlightSource(
    db
      .select({
        ownerId: sql<string>`cat_ids.value`,
        record: {
          name: foodProducts.name,
          startedAt: sql<Date>`${startedAt}`
            .mapWith(feedingRecordsTable.occurredAt)
            .as("started_at"),
          fedDates: sql<string[]>`${fedDates}`
            .mapWith(JSON.parse)
            .as("fed_dates"),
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
