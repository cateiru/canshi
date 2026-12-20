import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { type Announcement, announcements } from "@/db/schema";

/** 運営からのお知らせを読む。見つからなければ null */
export async function getAnnouncement(
  id: string,
  d1?: D1Database,
): Promise<Announcement | null> {
  const [announcement] = await getDb(d1)
    .select()
    .from(announcements)
    .where(eq(announcements.id, id))
    .limit(1);
  return announcement ?? null;
}
