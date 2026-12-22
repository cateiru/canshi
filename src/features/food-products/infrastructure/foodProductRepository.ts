import {
  and,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  notExists,
  sql,
} from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  catalogFoodProducts,
  feedingPresetItems,
  feedingRecordItems,
  feedingRecords,
  foodProducts,
  householdMembers,
} from "@/db/schema";
import { isHouseholdMemberCondition } from "@/features/households/infrastructure/queries";
import type { FoodProductRepository } from "../domain/foodProductRepository";

/** D1 に保存する `FoodProductRepository`。`d1` を省略すると Next.js のリクエストの D1 を使う */
export function createFoodProductRepository(
  d1?: D1Database,
): FoodProductRepository {
  const db = getDb(d1);
  const ofMember = (userId: string, id: string) =>
    and(
      eq(foodProducts.id, id),
      isHouseholdMemberCondition(foodProducts.householdId, userId),
    );
  // 保管庫の商品は、戻すまで編集・削除できない。確認の後に保管庫へ移された場合に書き換わらないよう、
  // 文の中でも確かめる
  const editableByMember = (userId: string, id: string) =>
    and(ofMember(userId, id), isNull(foodProducts.archivedAt));

  return {
    async addForMember(userId, householdId, content) {
      // 判定と登録の間に家から外された場合に登録が通らないよう、INSERT ... SELECT で
      // 登録先の家のメンバーの行があるときだけ 1 文で挿入する（`createCatForUser` と同じ）。
      // INSERT ... SELECT では列の既定値が使われないため ID はここで作り、列はテーブル定義と同じ並びにする
      const [created] = await db
        .insert(foodProducts)
        .select((qb) =>
          qb
            .select({
              id: sql`${crypto.randomUUID()}`.as("id"),
              householdId: householdMembers.householdId,
              name: sql`${content.name}`.as("name"),
              manufacturer: sql`${content.manufacturer}`.as("manufacturer"),
              amountUnit: sql`${content.amountUnit}`.as("amount_unit"),
              kcalPer100g: sql`${content.kcalPer100g}`.as("kcal_per_100g"),
              packageAmountG: sql`${content.packageAmountG}`.as(
                "package_amount_g",
              ),
              packageUnit: sql`${content.packageUnit}`.as("package_unit"),
              nutritionType: sql`${content.nutritionType}`.as("nutrition_type"),
              textureType: sql`${content.textureType}`.as("texture_type"),
              // sql`` には列の型変換がかからないため、JSON 列は文字列にして渡す
              lifeStages: sql`${JSON.stringify(content.lifeStages)}`.as(
                "life_stages",
              ),
              targetBreed: sql`${content.targetBreed}`.as("target_breed"),
              // 手動で登録した商品は、共通のごはん商品の追加元を持たない
              catalogFoodProductId: sql`NULL`.as("catalog_food_product_id"),
              createdAt: sql`(unixepoch())`.as("created_at"),
              updatedAt: sql`(unixepoch())`.as("updated_at"),
              archivedAt: sql`NULL`.as("archived_at"),
            })
            .from(householdMembers)
            .where(
              and(
                eq(householdMembers.householdId, householdId),
                eq(householdMembers.userId, userId),
              ),
            ),
        )
        .returning({ id: foodProducts.id });
      return created?.id ?? null;
    },

    async addFromCatalogForMember(
      userId,
      householdId,
      catalogFoodProductId,
      packageSize,
    ) {
      // 判定と追加の間に家から外された場合に追加が通らないよう、INSERT ... SELECT で
      // 追加先の家のメンバーの行と共通のごはん商品があるときだけ 1 文で挿入する
      // （`createFoodProduct` と同じ）。INSERT ... SELECT では列の既定値が使われないため
      // ID はここで作り、列はテーブル定義と同じ並びにする。
      // 選んだ内容量も、その時点の候補にあるときだけ挿入する（画面を開いてから管理画面で候補が
      // 変わったときに、候補にない内容量を追加しない）。
      // 同じ家に同じ共通のごはん商品は 1 件だけにする（一意インデックス）。古い画面から送られたり、
      // 同時に追加されたりしたときは挿入せず、null を返し、呼び出し側で追加済みかを確かめる
      const [created] = await db
        .insert(foodProducts)
        .select((qb) =>
          qb
            .select({
              id: sql`${crypto.randomUUID()}`.as("id"),
              householdId: householdMembers.householdId,
              name: catalogFoodProducts.name,
              manufacturer: catalogFoodProducts.manufacturer,
              amountUnit: catalogFoodProducts.amountUnit,
              kcalPer100g: catalogFoodProducts.kcalPer100g,
              packageAmountG: sql`${packageSize.amountG}`.as(
                "package_amount_g",
              ),
              packageUnit: sql`${packageSize.unit}`.as("package_unit"),
              nutritionType: catalogFoodProducts.nutritionType,
              textureType: catalogFoodProducts.textureType,
              lifeStages: catalogFoodProducts.lifeStages,
              targetBreed: catalogFoodProducts.targetBreed,
              catalogFoodProductId: catalogFoodProducts.id,
              createdAt: sql`(unixepoch())`.as("created_at"),
              updatedAt: sql`(unixepoch())`.as("updated_at"),
              archivedAt: sql`NULL`.as("archived_at"),
            })
            .from(catalogFoodProducts)
            .innerJoin(
              householdMembers,
              and(
                eq(householdMembers.householdId, householdId),
                eq(householdMembers.userId, userId),
              ),
            )
            .where(
              and(
                eq(catalogFoodProducts.id, catalogFoodProductId),
                // 先頭の候補は package_amount_g・package_unit、2 件目以降は package_sizes から取る
                // （`catalogPackageSizes` と同じ）
                sql`((
                ${catalogFoodProducts.packageAmountG} = ${packageSize.amountG}
                AND ${catalogFoodProducts.packageUnit} IS ${packageSize.unit}
              ) OR EXISTS (
                SELECT 1 FROM json_each(${catalogFoodProducts.packageSizes})
                WHERE json_each.key > 0
                  AND json_extract(json_each.value, '$.amountG') = ${packageSize.amountG}
                  AND json_extract(json_each.value, '$.unit') IS ${packageSize.unit}
              ))`,
              ),
            ),
        )
        .onConflictDoNothing()
        .returning({ id: foodProducts.id });
      return created?.id ?? null;
    },

    async updateForMember(userId, id, content) {
      const updated = await db
        .update(foodProducts)
        .set({ ...content, updatedAt: new Date() })
        .where(editableByMember(userId, id))
        .returning({ id: foodProducts.id });
      return updated.length > 0;
    },

    async removeForMember(userId, id) {
      // 論理削除したごはん記録の明細は商品を参照したまま残るため、外部キー制約で商品を削除できるよう、
      // その明細だけを先に物理削除する（削除済みの記録は表示しないため、明細が減っても画面は変わらない）。
      // 削除していない記録で使っている商品は、呼び出し元で削除前に断る。
      // 所属と保管庫の確認は商品の削除と同じ条件で行い、別の家の商品・保管庫の商品の明細には触れない
      const [, deleted] = await db.batch([
        db
          .delete(feedingRecordItems)
          .where(
            and(
              eq(feedingRecordItems.foodProductId, id),
              inArray(
                feedingRecordItems.feedingRecordId,
                db
                  .select({ id: feedingRecords.id })
                  .from(feedingRecords)
                  .where(isNotNull(feedingRecords.deletedAt)),
              ),
              exists(
                db
                  .select({ id: foodProducts.id })
                  .from(foodProducts)
                  .where(editableByMember(userId, id)),
              ),
            ),
          ),
        db
          .delete(foodProducts)
          .where(editableByMember(userId, id))
          .returning({ id: foodProducts.id }),
      ]);
      return deleted.length > 0;
    },

    async archiveForMember(userId, id) {
      // プリセットから選んだときに選べない商品が入力されないよう、プリセットに使われている商品は移さない。
      // 確認の後にプリセットで使われた場合に備えて、文の中で確かめる
      const archived = await db
        .update(foodProducts)
        .set({ archivedAt: new Date() })
        .where(
          and(
            editableByMember(userId, id),
            notExists(
              db
                .select({ id: feedingPresetItems.id })
                .from(feedingPresetItems)
                .where(eq(feedingPresetItems.foodProductId, id)),
            ),
          ),
        )
        .returning({ id: foodProducts.id });
      return archived.length > 0;
    },

    async restoreForMember(userId, id) {
      const restored = await db
        .update(foodProducts)
        .set({ archivedAt: null })
        .where(and(ofMember(userId, id), isNotNull(foodProducts.archivedAt)))
        .returning({ id: foodProducts.id });
      return restored.length > 0;
    },
  };
}
