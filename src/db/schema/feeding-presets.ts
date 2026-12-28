import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { FEEDING_MODES, GIVEN_AMOUNT_LEVELS } from "./feeding-modes";
import { foodProducts } from "./food-products";
import { households } from "./households";

/**
 * 複数のごはん商品を組み合わせた「1回の食事」のプリセット。
 * 商品と同様に家（`household_id`）に属し、その家のどの猫にも使い回せる。
 * 明細の商品はプリセットと同じ家の商品に限る
 */
export const feedingPresets = sqliteTable(
  "feeding_presets",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    // プリセットを管理する家。家に所属するユーザーだけがこのプリセットを参照・編集できる。
    // 家に紐付けられなかった導入前のプリセットは NULL のまま残り、どのユーザーからも見えない。
    // `scripts/link-household.mts` で家に紐付ける
    householdId: text("household_id").references(() => households.id),
    name: text("name").notNull(),
    // プリセットを選んだときに記録フォームへ反映する記録方法（feeding_records.mode と同じ）
    mode: text("mode", { enum: FEEDING_MODES }).notNull().default("strict"),
    // あいまいモードの増減率（%。feeding_records と同じ）。厳格モードのプリセットでは null
    givenAmountRate: real("given_amount_rate"),
    leftoverRate: real("leftover_rate"),
    // 家の中での並び順（小さいほど先頭）。並べ替えると、家のすべてのプリセットに 1 から順に振る。
    // 並べ替えたことがない・並べ替えた後に登録したプリセットは 0 のままで、先頭に新しい順で並ぶ
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    index("feeding_presets_household_id_created_at_idx").on(
      table.householdId,
      table.createdAt,
    ),
  ],
);

export type FeedingPreset = typeof feedingPresets.$inferSelect;
export type NewFeedingPreset = typeof feedingPresets.$inferInsert;

export const feedingPresetItems = sqliteTable("feeding_preset_items", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  presetId: text("preset_id")
    .notNull()
    .references(() => feedingPresets.id),
  foodProductId: text("food_product_id")
    .notNull()
    .references(() => foodProducts.id),
  // フォーム自動入力用のデフォルトの与える量。残した量はプリセットには
  // 持たせない（記録のたびに実測する値のため）。厳格モードのプリセットでは
  // givenAmountG（グラム）、あいまいモードのプリセットでは givenAmountLevel（段階）を持つ
  givenAmountG: real("given_amount_g"),
  givenAmountLevel: text("given_amount_level", { enum: GIVEN_AMOUNT_LEVELS }),
  // あいまいモードの基準量（feeding_record_items.base_amount と同じ）。厳格モードのプリセットでは null
  baseAmount: real("base_amount"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export type FeedingPresetItem = typeof feedingPresetItems.$inferSelect;
export type NewFeedingPresetItem = typeof feedingPresetItems.$inferInsert;
