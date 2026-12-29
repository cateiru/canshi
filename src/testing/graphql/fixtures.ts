import {
  cats,
  householdMembers,
  households,
  type User,
  users,
} from "@/db/schema";
import type { TestDb } from "@/db/testing/testDb";

/**
 * GraphQL のテストで使う、人・家・猫を入れる。ログインするのは `user`（user-1）。
 *
 * | 家 | メンバー | 猫 |
 * | --- | --- | --- |
 * | house-1 | user-1（オーナー）・family | cat-1、memorial（メモリーへ移した猫） |
 * | house-2 | user-2（オーナー） | other |
 */
export async function insertHouseholds(db: TestDb): Promise<{ user: User }> {
  const [user] = await db
    .insert(users)
    .values([
      { id: "user-1", name: "ユーザー1", email: "user-1@example.com" },
      { id: "family", name: "家族", email: "family@example.com" },
      { id: "user-2", name: "ユーザー2", email: "user-2@example.com" },
    ])
    .returning();
  await db.insert(households).values([
    { id: "house-1", name: "家1" },
    { id: "house-2", name: "ほかの人の家" },
  ]);
  await db.insert(householdMembers).values([
    { householdId: "house-1", userId: "user-1", role: "owner" },
    { householdId: "house-1", userId: "family", role: "member" },
    { householdId: "house-2", userId: "user-2", role: "owner" },
  ]);
  await db.insert(cats).values([
    { id: "cat-1", name: "たま", sex: "female", householdId: "house-1" },
    {
      id: "memorial",
      name: "しろ",
      sex: "male",
      householdId: "house-1",
      memorialDate: "2026-12-01",
    },
    { id: "other", name: "くろ", sex: "male", householdId: "house-2" },
  ]);
  return { user };
}
