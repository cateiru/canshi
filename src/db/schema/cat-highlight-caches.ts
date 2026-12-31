import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { cats } from "./cats";

/**
 * 猫ごとに 1 行残しておく、求めたハイライト。もとの記録からいつでも求め直せるため、消えても困らない。
 * `revision` が今の `cat_revisions` と、`app_version` が今の Worker の版と同じで、`expires_at` の前のときだけ使う
 */
export const catHighlightCaches = sqliteTable("cat_highlight_caches", {
  catId: text("cat_id")
    .primaryKey()
    .references(() => cats.id, { onDelete: "cascade" }),
  // もとの記録を読んだときの `cat_revisions.revision`
  revision: integer("revision").notNull(),
  // 求めた Worker の版の ID。カードの条件や形を変えた版で、前の版が求めたものを使わないようにする
  appVersion: text("app_version").notNull(),
  // 記録が変わらなくても中身が変わる日時。記録の日時と同じ naive UTC
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  // 見せたい順に並べた、すべてのハイライト（`src/domain/highlights/highlight.ts` の `ShownHighlight` の配列）
  highlights: text("highlights", { mode: "json" }).notNull(),
});

export type CatHighlightCache = typeof catHighlightCaches.$inferSelect;
