import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { emailSubscriptions } from "@/db/schema";
import type { EmailSubscriptionRepository } from "@/domain/email-notifications/emailSubscriptionRepository";

/** D1 に保存する `EmailSubscriptionRepository` */
export function createEmailSubscriptionRepository(
  d1: D1Database,
): EmailSubscriptionRepository {
  const db = getDb(d1);
  return {
    async subscribe(userId) {
      await db
        .insert(emailSubscriptions)
        .values({ userId })
        .onConflictDoNothing();
    },
    async unsubscribe(userId) {
      await db
        .delete(emailSubscriptions)
        .where(eq(emailSubscriptions.userId, userId));
    },
    async requestTest(userId, requestedAt) {
      const rows = await db
        .update(emailSubscriptions)
        .set({ testRequestedAt: requestedAt })
        .where(eq(emailSubscriptions.userId, userId))
        .returning({ userId: emailSubscriptions.userId });
      return { outcome: rows.length > 0 ? "requested" : "not-subscribed" };
    },
  };
}
