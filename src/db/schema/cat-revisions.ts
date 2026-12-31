import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { cats } from "./cats";

/**
 * 猫のハイライトのもとになるもの（猫・記録・設定など）を変えるたびに増える番号。行がなければ 0 とみなす。
 * 同じ秒に 2 回変わっても見分けられるよう、日時ではなく番号にする。
 *
 * 書き込みのたびに忘れずに増やすため、アプリではなくマイグレーションで作ったトリガー（`cat_revisions_on_*`）が
 * 増やす。アプリからは書き込まない。トリガーのあるテーブルを作り直すときの注意は `src/db/README.md` にある
 */
export const catRevisions = sqliteTable("cat_revisions", {
  // 猫の削除の途中でもトリガーが行を作るため、猫と一緒に消す
  catId: text("cat_id")
    .primaryKey()
    .references(() => cats.id, { onDelete: "cascade" }),
  revision: integer("revision").notNull(),
});

export type CatRevision = typeof catRevisions.$inferSelect;
