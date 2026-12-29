import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import type { UserRepository } from "@/domain/users/userRepository";

/** D1 に保存する `UserRepository` */
export function createUserRepository(d1: D1Database): UserRepository {
  const db = getDb(d1);
  return {
    async rename(userId, name) {
      await db
        .update(users)
        .set({ name, updatedAt: new Date() })
        .where(eq(users.id, userId));
    },
  };
}
