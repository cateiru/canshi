import { and, eq, isNull, lt, or } from "drizzle-orm";
import { getDb } from "@/db/client";
import { calendarFeeds } from "@/db/schema";
import type { CalendarFeedRepository } from "../domain/calendarFeedRepository";

/** D1 に保存する `CalendarFeedRepository`。`d1` を省略すると Next.js のリクエストの D1 を使う */
export function createCalendarFeedRepository(
  d1?: D1Database,
): CalendarFeedRepository {
  const db = getDb(d1);
  return {
    async upsert(userId, tokenHash, now) {
      // 作り直したときは、前のトークンで読んだ日時を引き継がない
      await db
        .insert(calendarFeeds)
        .values({ userId, tokenHash, createdAt: now, updatedAt: now })
        .onConflictDoUpdate({
          target: calendarFeeds.userId,
          set: { tokenHash, lastAccessedAt: null, updatedAt: now },
        });
    },

    async remove(userId) {
      const deleted = await db
        .delete(calendarFeeds)
        .where(eq(calendarFeeds.userId, userId))
        .returning({ id: calendarFeeds.id });
      return deleted.length > 0;
    },

    async recordAccess(tokenHash, now, intervalSeconds) {
      const threshold = new Date(now.getTime() - intervalSeconds * 1000);
      await db
        .update(calendarFeeds)
        .set({ lastAccessedAt: now })
        .where(
          and(
            eq(calendarFeeds.tokenHash, tokenHash),
            or(
              isNull(calendarFeeds.lastAccessedAt),
              lt(calendarFeeds.lastAccessedAt, threshold),
            ),
          ),
        );
    },
  };
}
