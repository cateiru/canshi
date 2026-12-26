import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { cats, householdMembers, households } from "@/db/schema";
import type { HouseholdRepository } from "../domain/householdRepository";
import { deleteHouseholdRows } from "./householdDeletion";

/**
 * `userId` がその家のオーナーであるときだけ真になる条件。読んでから書く方式だと、
 * 判定と更新の間にオーナーを移譲された場合に元オーナーの操作が通ってしまうため、
 * 更新・削除の WHERE に含めて 1 文で判定する
 */
export function isOwnerCondition(householdId: string, userId: string) {
  return sql`EXISTS (
    SELECT 1 FROM ${householdMembers} AS owner
    WHERE owner.household_id = ${householdId}
      AND owner.user_id = ${userId}
      AND owner.role = 'owner'
  )`;
}

/** D1 に保存する `HouseholdRepository`。`d1` を省略すると Next.js のリクエストの D1 を使う */
export function createHouseholdRepository(
  d1?: D1Database,
): HouseholdRepository {
  const db = getDb(d1);
  return {
    async addWithOwner(ownerUserId, name) {
      // 家だけが作られてオーナーのいない家が残らないよう、家とメンバーの追加は
      // 1 つの batch（トランザクション）で行う
      const householdId = crypto.randomUUID();
      await db.batch([
        db.insert(households).values({ id: householdId, name }),
        db
          .insert(householdMembers)
          .values({ householdId, userId: ownerUserId, role: "owner" }),
      ]);
      return householdId;
    },

    async renameAsOwner(householdId, ownerUserId, name) {
      const updated = await db
        .update(households)
        .set({ name, updatedAt: new Date() })
        .where(
          and(
            eq(households.id, householdId),
            isOwnerCondition(householdId, ownerUserId),
          ),
        )
        .returning({ id: households.id });
      return updated.length > 0;
    },

    async removeMemberAsOwner(householdId, ownerUserId, memberUserId) {
      const deleted = await db
        .delete(householdMembers)
        .where(
          and(
            eq(householdMembers.householdId, householdId),
            eq(householdMembers.userId, memberUserId),
            eq(householdMembers.role, "member"),
            isOwnerCondition(householdId, ownerUserId),
          ),
        )
        .returning({ userId: householdMembers.userId });
      return deleted.length > 0;
    },

    async removeSelfAsMember(householdId, userId) {
      const deleted = await db
        .delete(householdMembers)
        .where(
          and(
            eq(householdMembers.householdId, householdId),
            eq(householdMembers.userId, userId),
            eq(householdMembers.role, "member"),
          ),
        )
        .returning({ userId: householdMembers.userId });
      return deleted.length > 0;
    },

    async removeAsOwner(householdId, ownerUserId) {
      // 確認から削除までの間に、ほかのメンバーが猫を登録したりオーナーを移譲したりしうるため、
      // オーナーであること・猫がいないことは、batch のすべての文の WHERE で確かめる。
      // 条件を満たさないときは、どの文も行を消さない（batch の途中で条件は変わらない）
      const canRemove = and(
        isOwnerCondition(householdId, ownerUserId),
        sql`NOT EXISTS (
          SELECT 1 FROM ${cats} WHERE ${cats.householdId} = ${householdId}
        )`,
      );
      // 猫がいない家だけを削除するため、猫に紐付く記録（`cat_id` を持つ行）は対象にならない。
      // 結果は文の順に並ぶ。ID を返す支出記録（4 番目）・ごはん商品（7 番目）・記録の出力（12 番目）・
      // 家（14 番目）だけを取り出す
      const [
        ,
        ,
        ,
        deletedExpenses,
        ,
        ,
        deletedFoodProducts,
        ,
        ,
        ,
        ,
        deletedRecordExports,
        ,
        deletedHouseholds,
      ] = await db.batch([
        ...deleteHouseholdRows(db, (column) =>
          and(eq(column, householdId), canRemove),
        ),
        // オーナーの行が条件の判定に使われるため、メンバーは家本体の直前に消す
        // （SQLite は消す行を先に決めてから消すため、オーナーの行も含めて 1 文で消せる）
        db
          .delete(householdMembers)
          .where(and(eq(householdMembers.householdId, householdId), canRemove)),
        // オーナーの行はもう消えているため、オーナーであることの代わりに、メンバーが残っていない
        // （上の文でメンバーを消せた）ことを確かめる
        db
          .delete(households)
          .where(
            and(
              eq(households.id, householdId),
              sql`NOT EXISTS (
                SELECT 1 FROM ${householdMembers}
                WHERE ${householdMembers.householdId} = ${householdId}
              )`,
              sql`NOT EXISTS (
                SELECT 1 FROM ${cats} WHERE ${cats.householdId} = ${householdId}
              )`,
            ),
          )
          .returning({ id: households.id }),
      ]);
      if (deletedHouseholds.length === 0) {
        return null;
      }
      return {
        foodProductIds: deletedFoodProducts.map(({ id }) => id),
        expenseRecordIds: deletedExpenses.map(({ id }) => id),
        recordExportObjectKeys: deletedRecordExports.flatMap(({ objectKey }) =>
          objectKey ? [objectKey] : [],
        ),
      };
    },

    async transferOwnership(householdId, currentOwnerUserId, nextOwnerUserId) {
      const updated = await db
        .update(householdMembers)
        .set({
          role: sql`CASE WHEN ${householdMembers.userId} = ${nextOwnerUserId} THEN 'owner' ELSE 'member' END`,
        })
        .where(
          and(
            eq(householdMembers.householdId, householdId),
            inArray(householdMembers.userId, [
              currentOwnerUserId,
              nextOwnerUserId,
            ]),
            // 移譲元がオーナーで、移譲先がオーナーでないメンバーのときだけ書き換える
            sql`(
              SELECT COUNT(*) FROM ${householdMembers} AS m
              WHERE m.household_id = ${householdId}
                AND (
                  (m.user_id = ${currentOwnerUserId} AND m.role = 'owner')
                  OR (m.user_id = ${nextOwnerUserId} AND m.role = 'member')
                )
            ) = 2`,
          ),
        )
        .returning({ userId: householdMembers.userId });
      return updated.length === 2;
    },
  };
}
