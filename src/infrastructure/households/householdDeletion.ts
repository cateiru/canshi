import { inArray, type SQL } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import type { getDb } from "@/db/client";
import { deleteRecordChangeLogsOf } from "@/db/recordChangeLog";
import {
  expenseRecordCats,
  expenseRecordHospitalVisits,
  expenseRecords,
  feedingPresetItems,
  feedingPresets,
  feedingSchedules,
  foodProducts,
  householdInvitations,
  memoLabels,
  notifications,
  recordExports,
} from "@/db/schema";

/**
 * 家に属する行をすべて物理削除する文の列。1 つの `db.batch` に並べる。家の削除と、アカウントの削除
 * （自分だけの家をまとめて消す）で使う。
 *
 * 消す家は `inHouseholds` で絞り込む（家の ID の列を受け取り、条件を返す）。猫とその記録は扱わないため、
 * 猫がいない家だけを渡すか、先に `deleteCatRows` で消す。メンバーと家そのものは、消してよいかの条件の
 * 判定に使うことがあるため、呼び出し側で最後に消す。
 *
 * 外部キーはすべて ON DELETE no action のため、参照する側から順に消す。画像と zip を後から消せるよう、
 * 支出記録（4 番目）・ごはん商品（7 番目）は ID を、記録の出力（12 番目）はオブジェクトキーを返す
 */
export function deleteHouseholdRows(
  db: ReturnType<typeof getDb>,
  inHouseholds: (householdId: SQLiteColumn) => SQL | undefined,
) {
  const householdExpenseIds = db
    .select({ id: expenseRecords.id })
    .from(expenseRecords)
    .where(inHouseholds(expenseRecords.householdId));
  const householdPresetIds = db
    .select({ id: feedingPresets.id })
    .from(feedingPresets)
    .where(inHouseholds(feedingPresets.householdId));

  return [
    // 支出記録は論理削除したものも含めて物理削除するため、その履歴も消す。
    // 記録を消すと対象を選べなくなるため先に消す
    deleteRecordChangeLogsOf(
      db,
      "expense",
      expenseRecords,
      inHouseholds(expenseRecords.householdId),
    ),
    // 猫がいない家の支出に猫・通院記録の紐付けは残らないはずだが、残っていれば支出より先に消す
    db
      .delete(expenseRecordCats)
      .where(inArray(expenseRecordCats.expenseRecordId, householdExpenseIds)),
    db
      .delete(expenseRecordHospitalVisits)
      .where(
        inArray(
          expenseRecordHospitalVisits.expenseRecordId,
          householdExpenseIds,
        ),
      ),
    // 画像を消す対象を、batch で実際に削除した行から決めるため、ID を返す
    db
      .delete(expenseRecords)
      .where(inHouseholds(expenseRecords.householdId))
      .returning({ id: expenseRecords.id }),
    // プリセットの明細はプリセットとごはん商品の両方を参照するため、どちらよりも先に消す
    db
      .delete(feedingPresetItems)
      .where(inArray(feedingPresetItems.presetId, householdPresetIds)),
    db.delete(feedingPresets).where(inHouseholds(feedingPresets.householdId)),
    // ほかの家のごはん記録の明細から参照されている商品が残っていれば、外部キー制約で
    // batch 全体が失敗し、何も削除されない
    db
      .delete(foodProducts)
      .where(inHouseholds(foodProducts.householdId))
      .returning({ id: foodProducts.id }),
    db
      .delete(feedingSchedules)
      .where(inHouseholds(feedingSchedules.householdId)),
    // メモのラベル。メモとの紐付けは、猫がいない（メモがない）ため残っていない
    db.delete(memoLabels).where(inHouseholds(memoLabels.householdId)),
    // 家についての通知（ごはんの時間など）。送信の記録（push_deliveries）は ON DELETE CASCADE で消える
    db.delete(notifications).where(inHouseholds(notifications.householdId)),
    db
      .delete(householdInvitations)
      .where(inHouseholds(householdInvitations.householdId)),
    // 記録の出力。R2 の zip を消すため、オブジェクトキーを返す。処理中の出力も消す
    // （バッチは出力が消えていれば、作った zip を片付ける）
    db
      .delete(recordExports)
      .where(inHouseholds(recordExports.householdId))
      .returning({ objectKey: recordExports.objectKey }),
  ] as const;
}
