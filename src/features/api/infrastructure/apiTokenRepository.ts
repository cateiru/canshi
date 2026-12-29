import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { apiAccessLogs, apiTokens } from "@/db/schema";
import type { ApiTokenRepository } from "@/domain/api/apiTokenRepository";

/** D1 に保存する `ApiTokenRepository` */
export function createApiTokenRepository(d1: D1Database): ApiTokenRepository {
  const db = getDb(d1);
  const ownedBy = (userId: string, id: string) =>
    and(eq(apiTokens.id, id), eq(apiTokens.userId, userId));
  return {
    async add(userId, content) {
      const id = crypto.randomUUID();
      await db.insert(apiTokens).values({ id, userId, ...content });
      return id;
    },

    async updateCanWrite(userId, id, canWrite) {
      const updated = await db
        .update(apiTokens)
        .set({ canWrite, updatedAt: new Date() })
        .where(and(ownedBy(userId, id), isNotNull(apiTokens.canWrite)))
        .returning({ id: apiTokens.id });
      return updated.length > 0;
    },

    async remove(userId, id) {
      // 履歴がトークンを外部キーで参照しているため、先に履歴を消す
      const [, deleted] = await db.batch([
        db
          .delete(apiAccessLogs)
          .where(
            inArray(
              apiAccessLogs.apiTokenId,
              db
                .select({ id: apiTokens.id })
                .from(apiTokens)
                .where(ownedBy(userId, id)),
            ),
          ),
        db
          .delete(apiTokens)
          .where(ownedBy(userId, id))
          .returning({ id: apiTokens.id }),
      ]);
      return deleted.length > 0;
    },
  };
}
