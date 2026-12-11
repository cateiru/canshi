import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { catalogFoodProductRequests, notifications } from "@/db/schema";
import type { CatalogRequestRepository } from "../domain/catalogRequestRepository";

/** D1 に保存する `CatalogRequestRepository`。`d1` を省略すると Next.js のリクエストの D1 を使う */
export function createCatalogRequestRepository(
  d1?: D1Database,
): CatalogRequestRepository {
  const db = getDb(d1);
  return {
    async findById(id) {
      const [request] = await db
        .select()
        .from(catalogFoodProductRequests)
        .where(eq(catalogFoodProductRequests.id, id))
        .limit(1);
      return request ?? null;
    },

    async complete(id, notification) {
      // 同時に完了にされても、通知は重複を防ぐキーで 1 件にする。
      // INSERT ... SELECT では `$defaultFn` や SQL の既定値が効かないため、全カラムの値を
      // テーブル定義の順に明示する（`insertSymptomOngoingNotification` と同じ方式）
      const [, completed] = await db.batch([
        db
          .insert(notifications)
          .select(
            db
              .select({
                id: sql`${crypto.randomUUID()}`.as("id"),
                catId: sql`null`.as("catId"),
                householdId: sql`null`.as("householdId"),
                userId: catalogFoodProductRequests.userId,
                kind: sql`'catalog_request_completed'`.as("kind"),
                referenceId: catalogFoodProductRequests.id,
                dedupeKey: sql`${notification.dedupeKey}`.as("dedupeKey"),
                title: sql`${notification.title}`.as("title"),
                body: sql`${notification.body}`.as("body"),
                url: sql`${notification.url}`.as("url"),
                dueAt: sql`(unixepoch())`.as("dueAt"),
                status: sql`'pending'`.as("status"),
                snoozedUntil: sql`null`.as("snoozedUntil"),
                readAt: sql`null`.as("readAt"),
                pushedAt: sql`null`.as("pushedAt"),
                createdAt: sql`(unixepoch())`.as("createdAt"),
                updatedAt: sql`(unixepoch())`.as("updatedAt"),
              })
              .from(catalogFoodProductRequests)
              .where(
                and(
                  eq(catalogFoodProductRequests.id, id),
                  isNull(catalogFoodProductRequests.completedAt),
                ),
              ),
          )
          .onConflictDoNothing({ target: notifications.dedupeKey }),
        db
          .update(catalogFoodProductRequests)
          .set({ completedAt: sql`(unixepoch())` })
          .where(
            and(
              eq(catalogFoodProductRequests.id, id),
              isNull(catalogFoodProductRequests.completedAt),
            ),
          )
          .returning({ id: catalogFoodProductRequests.id }),
      ]);
      return completed.length > 0;
    },
  };
}
