import { inArray, sql } from "drizzle-orm";
import { catIdsTable } from "@/db/recordPages";
import { notificationSettings as settingsTable } from "@/db/schema";
import { resolveNotificationSettings } from "@/infrastructure/notifications/queries";
import { type HighlightSourceContext, highlightSource } from "../source";

/** 通知の設定。保存していないものは既定値で埋める */
export function notificationSettings({ db, catIds }: HighlightSourceContext) {
  return highlightSource(
    db
      .select()
      .from(settingsTable)
      .where(
        inArray(
          settingsTable.catId,
          sql`(SELECT cat_ids.value FROM ${catIdsTable(catIds)})`,
        ),
      ),
    (rows) => {
      const rowsByCat = Map.groupBy(rows, ({ catId }) => catId);
      return (catId) => {
        const saved = rowsByCat.get(catId) ?? [];
        return resolveNotificationSettings(
          saved,
          saved.flatMap(({ kind, referenceId }) =>
            kind === "cleaning_due" && referenceId ? [referenceId] : [],
          ),
        );
      };
    },
  );
}
