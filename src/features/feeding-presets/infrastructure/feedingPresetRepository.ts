import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  feedingPresetItems,
  feedingPresets,
  householdMembers,
} from "@/db/schema";
import { noArchivedFoodProductCondition } from "@/features/food-products/infrastructure/conditions";
import { isHouseholdMemberCondition } from "@/features/households/infrastructure/queries";
import {
  type FeedingPresetContent,
  feedingPresetFoodProductIds,
} from "../domain/feedingPreset";
import type { FeedingPresetRepository } from "../domain/feedingPresetRepository";

/** `userId` が家のメンバーであるときだけ 1 行を返す、INSERT ... SELECT の取得元 */
function memberRow(householdId: string, userId: string) {
  return and(
    eq(householdMembers.householdId, householdId),
    eq(householdMembers.userId, userId),
  );
}

/** 明細の商品がどれも保管庫にないときだけ真になる条件。同じ batch のすべての文に入れる */
function noArchivedProductCondition(content: FeedingPresetContent) {
  return noArchivedFoodProductCondition(feedingPresetFoodProductIds(content));
}

/** D1 に保存する `FeedingPresetRepository` */
export function createFeedingPresetRepository(
  d1: D1Database,
): FeedingPresetRepository {
  const db = getDb(d1);

  // 判定と書き込みの間に家から外された・商品が保管庫へ移された場合に明細だけが書き換わらないよう、明細は
  // 1 行ずつ INSERT ... SELECT にし、プリセットの家のメンバーの行があるときだけ挿入する。1 行ずつのため
  // D1 のバインド上限も超えない。呼び出し側で同じ batch に並べて原子性を保つ。
  // INSERT ... SELECT では列の既定値が使われないため ID はここで作り、列はテーブル定義と同じ並びにする
  function insertItems(
    presetId: string,
    householdId: string,
    userId: string,
    content: FeedingPresetContent,
  ) {
    return content.items.map((item) =>
      db.insert(feedingPresetItems).select((qb) =>
        qb
          .select({
            id: sql`${crypto.randomUUID()}`.as("id"),
            presetId: sql`${presetId}`.as("preset_id"),
            foodProductId: sql`${item.foodProductId}`.as("food_product_id"),
            givenAmountG: sql`${item.givenAmountG ?? null}`.as(
              "given_amount_g",
            ),
            givenAmountLevel: sql`${item.givenAmountLevel ?? null}`.as(
              "given_amount_level",
            ),
            baseAmount: sql`${item.baseAmount ?? null}`.as("base_amount"),
            sortOrder: sql`${item.sortOrder ?? 0}`.as("sort_order"),
          })
          .from(householdMembers)
          .where(
            and(
              memberRow(householdId, userId),
              noArchivedProductCondition(content),
            ),
          ),
      ),
    );
  }

  return {
    async findHouseholdIdForMember(userId, id) {
      const [row] = await db
        .select({ householdId: feedingPresets.householdId })
        .from(feedingPresets)
        .innerJoin(
          householdMembers,
          eq(feedingPresets.householdId, householdMembers.householdId),
        )
        .where(
          and(eq(feedingPresets.id, id), eq(householdMembers.userId, userId)),
        )
        .limit(1);
      return row?.householdId ?? null;
    },

    async addForMember(userId, householdId, content) {
      const presetId = crypto.randomUUID();
      // プリセットも明細と同じく、登録先の家のメンバーの行があり、保管庫の商品がないときだけ挿入する
      const [created] = await db.batch([
        db
          .insert(feedingPresets)
          .select((qb) =>
            qb
              .select({
                id: sql`${presetId}`.as("id"),
                householdId: householdMembers.householdId,
                name: sql`${content.name}`.as("name"),
                mode: sql`${content.mode}`.as("mode"),
                givenAmountRate: sql`${content.givenAmountRate ?? null}`.as(
                  "given_amount_rate",
                ),
                leftoverRate: sql`${content.leftoverRate ?? null}`.as(
                  "leftover_rate",
                ),
                // 並べ替えた後でも、登録したばかりのものは先頭に並べる
                sortOrder: sql`0`.as("sort_order"),
                createdAt: sql`(unixepoch())`.as("created_at"),
                updatedAt: sql`(unixepoch())`.as("updated_at"),
              })
              .from(householdMembers)
              .where(
                and(
                  memberRow(householdId, userId),
                  noArchivedProductCondition(content),
                ),
              ),
          )
          .returning({ id: feedingPresets.id }),
        ...insertItems(presetId, householdId, userId, content),
      ]);
      return created.length > 0 ? presetId : null;
    },

    async updateForMember(userId, householdId, id, content) {
      // 更新・明細の削除と挿入のいずれも、プリセットの家のメンバーであることと、保管庫の商品がないことを
      // 文の中で確かめる（家は登録後に変わらない）
      const [updated] = await db.batch([
        db
          .update(feedingPresets)
          .set({
            name: content.name,
            mode: content.mode,
            givenAmountRate: content.givenAmountRate,
            leftoverRate: content.leftoverRate,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(feedingPresets.id, id),
              isHouseholdMemberCondition(feedingPresets.householdId, userId),
              noArchivedProductCondition(content),
            ),
          )
          .returning({ id: feedingPresets.id }),
        db
          .delete(feedingPresetItems)
          .where(
            and(
              eq(feedingPresetItems.presetId, id),
              isHouseholdMemberCondition(householdId, userId),
              noArchivedProductCondition(content),
            ),
          ),
        ...insertItems(id, householdId, userId, content),
      ]);
      return updated.length > 0;
    },

    async reorderForMember(userId, householdId, ids) {
      // 家のプリセットをまとめて 1 つの文で書き換え、途中の並びが残らないようにする
      const reordered = await db
        .update(feedingPresets)
        .set({
          sortOrder: sql`coalesce((
            SELECT ordered.key + 1 FROM json_each(${JSON.stringify(ids)}) AS ordered
            WHERE ordered.value = ${feedingPresets.id}
          ), 0)`,
        })
        .where(
          and(
            eq(feedingPresets.householdId, householdId),
            isHouseholdMemberCondition(feedingPresets.householdId, userId),
          ),
        )
        .returning({ id: feedingPresets.id });
      return reordered.length > 0;
    },

    async removeForMember(userId, householdId, id) {
      await db.batch([
        db
          .delete(feedingPresetItems)
          .where(
            and(
              eq(feedingPresetItems.presetId, id),
              isHouseholdMemberCondition(householdId, userId),
            ),
          ),
        db
          .delete(feedingPresets)
          .where(
            and(
              eq(feedingPresets.id, id),
              isHouseholdMemberCondition(feedingPresets.householdId, userId),
            ),
          ),
      ]);
    },
  };
}
