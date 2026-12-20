import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { emailSubscriptions } from "@/db/schema";

/** ユーザーが、お知らせをメールでも受け取っているか */
export async function isSubscribedToEmail(
  userId: string,
  d1?: D1Database,
): Promise<boolean> {
  const rows = await getDb(d1)
    .select({ userId: emailSubscriptions.userId })
    .from(emailSubscriptions)
    .where(eq(emailSubscriptions.userId, userId));
  return rows.length > 0;
}
