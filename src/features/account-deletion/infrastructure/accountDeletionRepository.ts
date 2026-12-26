import { and, eq, inArray, isNull, or, type SQL, sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import { getDb } from "@/db/client";
import {
  aiEvaluations,
  apiAccessLogs,
  apiTokens,
  appLoginCodes,
  calendarFeeds,
  cats,
  emailDeliveries,
  emailSubscriptions,
  expenseRecords,
  feedingPresetItems,
  feedingPresets,
  feedingRecordItems,
  feedingRecords,
  foodProducts,
  householdInvitations,
  householdMembers,
  households,
  inquiries,
  inquiryMessages,
  mcpConnectionUsages,
  mcpPermissions,
  mediaAssets,
  notifications,
  oauthKvEntries,
  pushSubscriptions,
  recordChangeLogs,
  recordExports,
  sessions,
  users,
} from "@/db/schema";
import { deleteCatRows } from "@/features/cats/infrastructure/catDeletion";
import { EXPENSE_MEDIA_TYPE } from "@/features/expenses/domain/media";
import { FOOD_PRODUCT_MEDIA_TYPE } from "@/features/food-products/domain/media";
import { deleteHouseholdRows } from "@/features/households/infrastructure/householdDeletion";
import { PENDING_MEDIA_RECORD_TYPE } from "@/features/media/domain/recordTypes";
import { USER_ICON_MEDIA_TYPE } from "@/features/users/domain/media";
import {
  type AccountDeletionHousehold,
  DELETED_USER_NAME,
  type HouseholdSuccessor,
} from "../domain/accountDeletion";
import type { AccountDeletionRepository } from "../domain/accountDeletionRepository";

type Db = ReturnType<typeof getDb>;

/**
 * 列の値が `values` のどれかか。ID の数は D1 のバインドパラメーターの上限を超えうるため、
 * 1 つの JSON の文字列にして渡す
 */
function isOneOf(column: SQLiteColumn | SQL, values: readonly string[]): SQL {
  return sql`${column} IN (SELECT value FROM json_each(${JSON.stringify(values)}))`;
}

const idsOf = (
  planned: readonly AccountDeletionHousehold[],
  action: AccountDeletionHousehold["action"],
) => planned.filter((household) => household.action === action);

/** D1 に保存する `AccountDeletionRepository`。`d1` を省略すると Next.js のリクエストの D1 を使う */
export function createAccountDeletionRepository(
  d1?: D1Database,
): AccountDeletionRepository {
  const db = getDb(d1);
  return {
    async remove(userId, planned, successors) {
      // 家と記録を消す文・引き継ぐ文・アカウントの情報を消す文を、1 つの batch（トランザクション）で実行する。
      // 確かめた内容と今の状態が合うことは、最初の文の WHERE で確かめる。通ったときだけ、この処理の ID
      // （`deletion_id`）がユーザーの行に入り、後の文はどれもそれを条件にするため、合わなければ何も変わらない
      const deletionId = crypto.randomUUID();
      const isDeleting = sql`EXISTS (
        SELECT 1 FROM ${users} AS deleting
        WHERE deleting.id = ${userId} AND deleting.deletion_id = ${deletionId}
      )`;
      const ifDeleting = (condition: SQL | undefined) =>
        sql`(${condition} AND ${isDeleting})`;

      const deletedHouseholdIds = idsOf(planned, "delete").map(({ id }) => id);
      const inHouseholds = (householdId: SQLiteColumn) =>
        ifDeleting(isOneOf(householdId, deletedHouseholdIds));
      const inCats = (catId: SQLiteColumn) =>
        inArray(
          catId,
          db
            .select({ id: cats.id })
            .from(cats)
            .where(inHouseholds(cats.householdId)),
        );
      const isDeletedMedia = deletedMediaCondition(db, {
        userId,
        inHouseholds,
        inCats,
        ifDeleting,
      });

      const [claimed, , , , , deletedMedia, deletedExports] = await db.batch([
        db
          .update(users)
          .set({
            deletedAt: new Date(),
            deletionId,
            email: null,
            emailHash: null,
            iconMediaAssetId: null,
            role: "member",
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(users.id, userId),
              isNull(users.deletedAt),
              matchesPlan(userId, planned, successors),
            ),
          )
          .returning({ id: users.id }),
        db
          .update(householdMembers)
          .set({ role: "owner" })
          .where(ifDeleting(isSuccessor(successors))),
        // 以前は、ねこを別の家へ移せた。残る家の記録・プリセットから使われているごはん商品は消せないため、
        // 家から切り離して、その記録の表示のためだけに残す（どのユーザーの商品の一覧にも出ない）
        db
          .update(foodProducts)
          .set({ householdId: null })
          .where(
            and(
              inHouseholds(foodProducts.householdId),
              isUsedOutside(db, { inHouseholds, inCats }),
            ),
          ),
        // ねこのプロフィール画像は、ねこと画像が互いを参照するため、画像より先に参照を外す
        db
          .update(cats)
          .set({ profileMediaAssetId: null })
          .where(inHouseholds(cats.householdId)),
        db
          .delete(aiEvaluations)
          .where(
            inArray(
              aiEvaluations.mediaAssetId,
              db
                .select({ id: mediaAssets.id })
                .from(mediaAssets)
                .where(isDeletedMedia),
            ),
          ),
        db.delete(mediaAssets).where(isDeletedMedia).returning({
          objectKey: mediaAssets.objectKey,
          thumbnailObjectKey: mediaAssets.thumbnailObjectKey,
        }),
        // 下の `deleteHouseholdRows` でも消すが、zip のキーを受け取るために先に消す
        db
          .delete(recordExports)
          .where(inHouseholds(recordExports.householdId))
          .returning({ objectKey: recordExports.objectKey }),
        ...deleteCatRows(db, inCats),
        ...deleteHouseholdRows(db, inHouseholds),
        // 抜ける家・引き継いだ家・消す家の、どのメンバーからも外す
        db
          .delete(householdMembers)
          .where(ifDeleting(eq(householdMembers.userId, userId))),
        db.delete(households).where(inHouseholds(households.id)),
        ...deleteAccountRows(db, userId, ifDeleting),
        // 名前は、残る家の記録の履歴に出すためだけに残す。履歴がなければ名前も消す
        db
          .update(users)
          .set({ name: DELETED_USER_NAME })
          .where(
            and(
              eq(users.id, userId),
              eq(users.deletionId, deletionId),
              sql`NOT EXISTS (
                SELECT 1 FROM ${recordChangeLogs}
                WHERE ${recordChangeLogs.userId} = ${userId}
              )`,
            ),
          ),
      ]);
      if (claimed.length === 0) {
        return null;
      }
      return {
        mediaObjectKeys: deletedMedia.flatMap(
          ({ objectKey, thumbnailObjectKey }) =>
            thumbnailObjectKey ? [objectKey, thumbnailObjectKey] : [objectKey],
        ),
        recordExportObjectKeys: deletedExports.flatMap(({ objectKey }) =>
          objectKey ? [objectKey] : [],
        ),
      };
    },
  };
}

/** `household_members` の行が、引き継ぐ人のものか */
function isSuccessor(successors: readonly HouseholdSuccessor[]): SQL {
  return isOneOf(
    sql`json_array(${householdMembers.householdId}, ${householdMembers.userId})`,
    successors.map(({ householdId, userId }) =>
      JSON.stringify([householdId, userId]),
    ),
  );
}

/**
 * 今の状態が、確かめた内容と合っているか。どれも「数が同じで、すべて確かめたものの中にある」ことで比べる
 *
 * - 入っている家と、そこでの権限
 * - 削除する家に、ほかのメンバーがいない。ねこの増減もない
 * - 引き継ぐ人が、今もその家のメンバーである
 */
function matchesPlan(
  userId: string,
  planned: readonly AccountDeletionHousehold[],
  successors: readonly HouseholdSuccessor[],
): SQL {
  const deleted = idsOf(planned, "delete");
  const deletedIds = deleted.map(({ id }) => id);
  const owned = idsOf(planned, "transfer").map(({ id }) => id);
  const joined = idsOf(planned, "leave").map(({ id }) => id);
  const catIds = deleted.flatMap(({ cats }) => cats.map(({ id }) => id));
  const isMine = eq(householdMembers.userId, userId);
  const countMembers = (condition: SQL | undefined) =>
    sql`(SELECT COUNT(*) FROM ${householdMembers} WHERE ${condition})`;
  const countCats = (condition: SQL | undefined) =>
    sql`(SELECT COUNT(*) FROM ${cats} WHERE ${condition})`;
  const isInDeleted = isOneOf(cats.householdId, deletedIds);
  return sql`(
    ${countMembers(isMine)} = ${planned.length}
    AND ${countMembers(
      and(
        isMine,
        or(
          isOneOf(householdMembers.householdId, deletedIds),
          and(
            isOneOf(householdMembers.householdId, owned),
            eq(householdMembers.role, "owner"),
          ),
          and(
            isOneOf(householdMembers.householdId, joined),
            eq(householdMembers.role, "member"),
          ),
        ),
      ),
    )} = ${planned.length}
    AND ${countMembers(isOneOf(householdMembers.householdId, deletedIds))} = ${deletedIds.length}
    AND ${countCats(isInDeleted)} = ${catIds.length}
    AND ${countCats(and(isInDeleted, isOneOf(cats.id, catIds)))} = ${catIds.length}
    AND ${countMembers(isSuccessor(successors))} = ${owned.length}
  )`;
}

/** 消す家のごはん商品が、残る家のごはん記録・プリセットから使われているか */
function isUsedOutside(
  db: Db,
  {
    inHouseholds,
    inCats,
  }: Record<"inHouseholds" | "inCats", (column: SQLiteColumn) => SQL>,
) {
  return or(
    inArray(
      foodProducts.id,
      db
        .select({ id: feedingRecordItems.foodProductId })
        .from(feedingRecordItems)
        .innerJoin(
          feedingRecords,
          eq(feedingRecords.id, feedingRecordItems.feedingRecordId),
        )
        .where(sql`NOT ${inCats(feedingRecords.catId)}`),
    ),
    inArray(
      foodProducts.id,
      db
        .select({ id: feedingPresetItems.foodProductId })
        .from(feedingPresetItems)
        .innerJoin(
          feedingPresets,
          eq(feedingPresets.id, feedingPresetItems.presetId),
        )
        .where(
          sql`(${feedingPresets.householdId} IS NULL OR NOT ${inHouseholds(feedingPresets.householdId)})`,
        ),
    ),
  );
}

/**
 * 一緒に消す写真・動画。消すねこの記録とプロフィール画像、消す家の支出・ごはん商品の画像、本人のアイコン、
 * 本人がアップロードした下書き。残る家の記録に本人が付けた写真は、家で共有しているものなので残す
 */
function deletedMediaCondition(
  db: Db,
  {
    userId,
    inHouseholds,
    inCats,
    ifDeleting,
  }: {
    userId: string;
    inHouseholds: (column: SQLiteColumn) => SQL;
    inCats: (column: SQLiteColumn) => SQL;
    ifDeleting: (condition: SQL | undefined) => SQL;
  },
) {
  return or(
    inCats(mediaAssets.catId),
    and(
      eq(mediaAssets.recordType, EXPENSE_MEDIA_TYPE),
      inArray(
        mediaAssets.recordId,
        db
          .select({ id: expenseRecords.id })
          .from(expenseRecords)
          .where(inHouseholds(expenseRecords.householdId)),
      ),
    ),
    and(
      eq(mediaAssets.recordType, FOOD_PRODUCT_MEDIA_TYPE),
      inArray(
        mediaAssets.recordId,
        db
          .select({ id: foodProducts.id })
          .from(foodProducts)
          .where(inHouseholds(foodProducts.householdId)),
      ),
    ),
    ifDeleting(
      or(
        and(
          eq(mediaAssets.recordType, USER_ICON_MEDIA_TYPE),
          eq(mediaAssets.recordId, userId),
        ),
        and(
          eq(mediaAssets.recordType, PENDING_MEDIA_RECORD_TYPE),
          eq(mediaAssets.uploadedByUserId, userId),
        ),
      ),
    ),
  );
}

/**
 * アカウントの情報（ログイン・通知・外部接続・お問い合わせ）を消す文の列。家で共有しているもの（記録の履歴、
 * 使われた招待、残る家の記録の出力）は、ほかのメンバーのために残す
 */
function deleteAccountRows(
  db: Db,
  userId: string,
  ifDeleting: (condition: SQL | undefined) => SQL,
) {
  const isMine = (column: SQLiteColumn) => ifDeleting(eq(column, userId));
  // 主キーの索引を使えるよう、先頭の一致を範囲で書く（`;` は `:` の次の文字）
  const hasKeyPrefix = (prefix: string) =>
    sql`(${oauthKvEntries.key} >= ${`${prefix}:${userId}:`} AND ${oauthKvEntries.key} < ${`${prefix}:${userId};`})`;
  return [
    db.delete(sessions).where(isMine(sessions.userId)),
    db.delete(appLoginCodes).where(isMine(appLoginCodes.userId)),
    // 送信の記録（push_deliveries）・テスト通知の予約は、ON DELETE CASCADE で消える
    db.delete(pushSubscriptions).where(isMine(pushSubscriptions.userId)),
    db.delete(emailDeliveries).where(isMine(emailDeliveries.userId)),
    db.delete(emailSubscriptions).where(isMine(emailSubscriptions.userId)),
    db.delete(notifications).where(isMine(notifications.userId)),
    db
      .delete(apiAccessLogs)
      .where(
        inArray(
          apiAccessLogs.apiTokenId,
          db
            .select({ id: apiTokens.id })
            .from(apiTokens)
            .where(isMine(apiTokens.userId)),
        ),
      ),
    db.delete(apiTokens).where(isMine(apiTokens.userId)),
    db.delete(calendarFeeds).where(isMine(calendarFeeds.userId)),
    // AI との接続。トークンの更新と重なって書き戻されても、ユーザーがいないため使えない（`mcp/presentation/agent.ts`）
    db
      .delete(oauthKvEntries)
      .where(
        ifDeleting(sql`(${hasKeyPrefix("grant")} OR ${hasKeyPrefix("token")})`),
      ),
    db.delete(mcpPermissions).where(isMine(mcpPermissions.userId)),
    db.delete(mcpConnectionUsages).where(isMine(mcpConnectionUsages.userId)),
    db
      .delete(inquiryMessages)
      .where(
        inArray(
          inquiryMessages.inquiryId,
          db
            .select({ id: inquiries.id })
            .from(inquiries)
            .where(isMine(inquiries.userId)),
        ),
      ),
    db.delete(inquiries).where(isMine(inquiries.userId)),
    // まだ使われていない招待は、招待した人がいなくなるため使えなくする
    db
      .delete(householdInvitations)
      .where(
        and(
          isMine(householdInvitations.createdByUserId),
          isNull(householdInvitations.acceptedByUserId),
        ),
      ),
  ] as const;
}
