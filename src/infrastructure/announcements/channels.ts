import { and, eq, exists, ne, or, sql } from "drizzle-orm";
import type { getDb } from "@/db/client";
import { announcements, notifications } from "@/db/schema";

/** 通知センターのほかに、通知を送る手段ごとの、お知らせで送るかを選んだ列 */
const CHANNEL_COLUMNS = {
  push: announcements.sendsPush,
  email: announcements.sendsEmail,
} as const;

/**
 * 通知のうち、`channel` で送らないと選んで送った運営からのお知らせを除く条件。お知らせのほかの通知には
 * 影響しない。`notifications` を読むクエリの WHERE に使う
 */
export function sendableOnChannel(
  db: ReturnType<typeof getDb>,
  channel: keyof typeof CHANNEL_COLUMNS,
) {
  return or(
    ne(notifications.kind, "announcement"),
    exists(
      db
        .select({ exists: sql`1` })
        .from(announcements)
        .where(
          and(
            eq(announcements.id, notifications.referenceId),
            eq(CHANNEL_COLUMNS[channel], true),
          ),
        ),
    ),
  );
}
