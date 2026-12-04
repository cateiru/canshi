import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { calendarFeeds } from "@/db/schema";

/** ユーザーの購読 URL。発行していなければ null。トークンのハッシュは返さない */
export async function getCalendarFeedForUser(userId: string, d1?: D1Database) {
  const [feed] = await getDb(d1)
    .select({
      id: calendarFeeds.id,
      lastAccessedAt: calendarFeeds.lastAccessedAt,
      createdAt: calendarFeeds.createdAt,
      updatedAt: calendarFeeds.updatedAt,
    })
    .from(calendarFeeds)
    .where(eq(calendarFeeds.userId, userId))
    .limit(1);
  return feed ?? null;
}

/** トークンのハッシュから購読 URL を探す。見つからなければ null */
export async function findCalendarFeedByTokenHash(
  tokenHash: string,
  d1?: D1Database,
) {
  const [feed] = await getDb(d1)
    .select({ id: calendarFeeds.id, userId: calendarFeeds.userId })
    .from(calendarFeeds)
    .where(eq(calendarFeeds.tokenHash, tokenHash))
    .limit(1);
  return feed ?? null;
}
