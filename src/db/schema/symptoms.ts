import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { cats } from "./cats";
import { hospitalVisits } from "./hospital-visits";

/** 症状の状態。ongoing=継続中、improving=改善、resolved=解消 */
export const SYMPTOM_STATUSES = ["ongoing", "improving", "resolved"] as const;

export type SymptomStatus = (typeof SYMPTOM_STATUSES)[number];

export const symptoms = sqliteTable(
  "symptoms",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    catId: text("cat_id")
      .notNull()
      .references(() => cats.id),
    symptomType: text("symptom_type").notNull(),
    // 発症日時。タイムライン集約における代表の発生日時列（src/db/README.md 参照）
    onsetAt: integer("onset_at", { mode: "timestamp" }).notNull(),
    frequencyOrSeverity: text("frequency_or_severity"),
    appetiteNote: text("appetite_note"),
    energyNote: text("energy_note"),
    status: text("status", { enum: SYMPTOM_STATUSES }).notNull(),
    memo: text("memo"),
    // 13（通院記録）で後付けした、紐付く通院記録への外部キー
    hospitalVisitId: text("hospital_visit_id").references(
      (): AnySQLiteColumn => hospitalVisits.id,
    ),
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
    // 猫ごとの一覧を新しい順に読むため
    index("symptoms_cat_id_onset_at_idx").on(table.catId, table.onsetAt),
  ],
);

export type Symptom = typeof symptoms.$inferSelect;
export type NewSymptom = typeof symptoms.$inferInsert;
