import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { cats } from "./cats";
import {
  FEEDING_MODES,
  GIVEN_AMOUNT_LEVELS,
  LEFTOVER_LEVELS,
} from "./feeding-modes";
import { foodProducts } from "./food-products";

/**
 * ごはん記録のヘッダー。1回の食事に複数の商品（ウェット＋カリカリなど）を
 * 組み合わせられるよう、商品ごとの量は `feedingRecordItems` に分離している。
 */
export const feedingRecords = sqliteTable(
  "feeding_records",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    catId: text("cat_id")
      .notNull()
      .references(() => cats.id),
    occurredAt: integer("occurred_at", { mode: "timestamp" }).notNull(),
    mode: text("mode", { enum: FEEDING_MODES }).notNull().default("strict"),
    // あいまいモードの段階を量に直すときの増減率（%）。厳格モードの記録と、増減率を持つ前の記録では null
    givenAmountRate: real("given_amount_rate"),
    leftoverRate: real("leftover_rate"),
    memo: text("memo"),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    // 記録を削除した日時。削除は論理削除で、NULL でない行は削除済みとして読み取り・更新から除く（猫・家を削除したときは物理削除する）
    deletedAt: integer("deleted_at", { mode: "timestamp" }),
  },
  (table) => [
    // ごはんの時間の通知で、猫ごとに直近の記録を期間で絞って読むため
    // （`src/features/notifications/infrastructure/notificationGenerationRepository.ts`）
    index("feeding_records_cat_id_occurred_at_idx").on(
      table.catId,
      table.occurredAt,
    ),
  ],
);

export type FeedingRecord = typeof feedingRecords.$inferSelect;
export type NewFeedingRecord = typeof feedingRecords.$inferInsert;

export const feedingRecordItems = sqliteTable(
  "feeding_record_items",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    feedingRecordId: text("feeding_record_id")
      .notNull()
      .references(() => feedingRecords.id),
    foodProductId: text("food_product_id")
      .notNull()
      .references(() => foodProducts.id),
    // 量った量は厳格モードの記録でだけ持ち、あいまいモードの記録では null
    givenAmountG: real("given_amount_g"),
    leftoverAmountG: real("leftover_amount_g"),
    // 商品のカロリー改定後も過去記録の値が変わらないよう、保存時に計算した値を保持する。
    // あいまいモードの記録では基準量・増減率と段階から計算し、基準量がなければ null
    estimatedIntakeG: real("estimated_intake_g"),
    estimatedKcal: real("estimated_kcal"),
    // 段階での量はあいまいモードの記録でだけ持ち、厳格モードの記録では null
    givenAmountLevel: text("given_amount_level", { enum: GIVEN_AMOUNT_LEVELS }),
    leftoverLevel: text("leftover_level", { enum: LEFTOVER_LEVELS }),
    // あいまいモードの「普通」にあたる量（商品の単位。g か ml）。厳格モードの記録と、基準量を
    // 指定していない記録（基準量を持つ前の記録・外部接続で省略した記録）では null
    baseAmount: real("base_amount"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    // ごはん記録ごとに、組み合わせた商品の明細をまとめて読むため
    index("feeding_record_items_feeding_record_id_idx").on(
      table.feedingRecordId,
    ),
    // ごはん商品の一覧で、商品がごはん記録に使われているか（削除できるか）を調べるため
    index("feeding_record_items_food_product_id_idx").on(table.foodProductId),
  ],
);

export type FeedingRecordItem = typeof feedingRecordItems.$inferSelect;
export type NewFeedingRecordItem = typeof feedingRecordItems.$inferInsert;
