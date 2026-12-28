import { inArray, type SQL } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import type { getDb } from "@/db/client";
import { deleteRecordChangeLogsOf } from "@/db/recordChangeLog";
import {
  brushingRecords,
  cats,
  cleaningRecords,
  cleaningTargets,
  expenseRecordCats,
  expenseRecordHospitalVisits,
  feedingRecordItems,
  feedingRecords,
  hospitalVisits,
  medicationDoses,
  medications,
  memoRecordLabels,
  memoRecords,
  notificationSettings,
  notifications,
  poopRecords,
  shampooRecords,
  symptoms,
  vomitRecords,
  waterRecords,
  weightRecords,
} from "@/db/schema";

/**
 * 猫と、その猫に属する行をすべて物理削除する文の列。記録は論理削除したものも含む。1 つの `db.batch` に
 * 並べて、途中で失敗して一部だけ消えた状態を作らないようにする。猫の削除と、アカウントの削除
 * （自分だけの家の猫をまとめて消す）で使う。
 *
 * 消す猫は `inCats` で絞り込む（猫の ID の列を受け取り、条件を返す）。添付した写真・動画（`media_assets` と
 * R2）は消さないため、呼び出し側で先に消しておく。
 *
 * 各記録テーブルは cats.id への外部キー制約（ON DELETE no action）を持つため、猫本体より先に紐づく記録を
 * 削除する。symptoms と hospital_visits は互いを参照しうるため、削除前にまず双方の紐付け
 * （hospital_visit_id / symptom_id）を解除して循環を断ち切る。medications.symptom_id が symptoms を
 * 参照しているため、medications（と、それに依存する medicationDoses）は symptoms より先に削除する
 */
export function deleteCatRows(
  db: ReturnType<typeof getDb>,
  inCats: (catId: SQLiteColumn) => SQL,
) {
  return [
    // 記録を物理削除するため、その履歴も消す。記録を消すと対象を選べなくなるため先に消す。
    // 支出記録は猫を削除しても残すため、履歴も残す
    deleteRecordChangeLogsOf(
      db,
      "feeding_record",
      feedingRecords,
      inCats(feedingRecords.catId),
    ),
    deleteRecordChangeLogsOf(
      db,
      "poop_record",
      poopRecords,
      inCats(poopRecords.catId),
    ),
    deleteRecordChangeLogsOf(
      db,
      "weight_record",
      weightRecords,
      inCats(weightRecords.catId),
    ),
    deleteRecordChangeLogsOf(
      db,
      "vomit_record",
      vomitRecords,
      inCats(vomitRecords.catId),
    ),
    deleteRecordChangeLogsOf(
      db,
      "water_record",
      waterRecords,
      inCats(waterRecords.catId),
    ),
    deleteRecordChangeLogsOf(
      db,
      "shampoo_record",
      shampooRecords,
      inCats(shampooRecords.catId),
    ),
    deleteRecordChangeLogsOf(
      db,
      "brushing_record",
      brushingRecords,
      inCats(brushingRecords.catId),
    ),
    deleteRecordChangeLogsOf(
      db,
      "memo_record",
      memoRecords,
      inCats(memoRecords.catId),
    ),
    deleteRecordChangeLogsOf(
      db,
      "cleaning_record",
      cleaningRecords,
      inCats(cleaningRecords.catId),
    ),
    deleteRecordChangeLogsOf(
      db,
      "hospital_visit",
      hospitalVisits,
      inCats(hospitalVisits.catId),
    ),
    deleteRecordChangeLogsOf(
      db,
      "medication_dose",
      medicationDoses,
      inCats(medicationDoses.catId),
    ),
    deleteRecordChangeLogsOf(
      db,
      "medication",
      medications,
      inCats(medications.catId),
    ),
    deleteRecordChangeLogsOf(db, "symptom", symptoms, inCats(symptoms.catId)),
    // feeding_record_items は feeding_records を参照するため、記録より先に明細を削除する
    db
      .delete(feedingRecordItems)
      .where(
        inArray(
          feedingRecordItems.feedingRecordId,
          db
            .select({ id: feedingRecords.id })
            .from(feedingRecords)
            .where(inCats(feedingRecords.catId)),
        ),
      ),
    db.delete(feedingRecords).where(inCats(feedingRecords.catId)),
    db.delete(poopRecords).where(inCats(poopRecords.catId)),
    db.delete(weightRecords).where(inCats(weightRecords.catId)),
    db.delete(vomitRecords).where(inCats(vomitRecords.catId)),
    db.delete(waterRecords).where(inCats(waterRecords.catId)),
    db.delete(shampooRecords).where(inCats(shampooRecords.catId)),
    db.delete(brushingRecords).where(inCats(brushingRecords.catId)),
    // メモに付けたラベルの紐付けも、メモより先に消す。ラベルそのものは家に属するため残す
    db
      .delete(memoRecordLabels)
      .where(
        inArray(
          memoRecordLabels.memoRecordId,
          db
            .select({ id: memoRecords.id })
            .from(memoRecords)
            .where(inCats(memoRecords.catId)),
        ),
      ),
    db.delete(memoRecords).where(inCats(memoRecords.catId)),
    // cleaning_records は cats・cleaning_targets の双方を参照するため、
    // cleaning_targets より先に削除する
    db.delete(cleaningRecords).where(inCats(cleaningRecords.catId)),
    db.delete(cleaningTargets).where(inCats(cleaningTargets.catId)),
    // 支出記録そのものはすべての猫で共通のため削除せず、この猫との紐付けだけを外す。
    // 結果として関連する猫が 0 件になった支出は「どの猫にも紐付かない共通の支出」として残る
    db.delete(expenseRecordCats).where(inCats(expenseRecordCats.catId)),
    db
      .update(symptoms)
      .set({ hospitalVisitId: null })
      .where(inCats(symptoms.catId)),
    db
      .update(medications)
      .set({ hospitalVisitId: null })
      .where(inCats(medications.catId)),
    db
      .update(hospitalVisits)
      .set({ symptomId: null })
      .where(inCats(hospitalVisits.catId)),
    // expense_record_hospital_visits も hospital_visits を参照しているため、
    // 通院記録を削除する前に紐付けを外す。支出記録そのものは家計簿として残す
    db
      .delete(expenseRecordHospitalVisits)
      .where(
        inArray(
          expenseRecordHospitalVisits.hospitalVisitId,
          db
            .select({ id: hospitalVisits.id })
            .from(hospitalVisits)
            .where(inCats(hospitalVisits.catId)),
        ),
      ),
    db.delete(hospitalVisits).where(inCats(hospitalVisits.catId)),
    db.delete(medicationDoses).where(inCats(medicationDoses.catId)),
    db.delete(medications).where(inCats(medications.catId)),
    db.delete(symptoms).where(inCats(symptoms.catId)),
    db.delete(notifications).where(inCats(notifications.catId)),
    db.delete(notificationSettings).where(inCats(notificationSettings.catId)),
    db.delete(cats).where(inCats(cats.id)),
  ] as const;
}
