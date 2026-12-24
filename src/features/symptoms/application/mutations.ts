import type { RecordActor } from "@/db/schema";
import { createHospitalVisitRepository } from "@/features/hospital-visits/infrastructure/hospitalVisitRepository";
import { createNotificationRepository } from "@/features/notifications/infrastructure/notificationRepository";
import type { SymptomFormInput } from "../domain/schema";
import { toSymptomContent } from "../domain/symptom";
import { createSymptomRepository } from "../infrastructure/symptomRepository";

/*
 * 症状の記録の保存（ユースケース）。画面（`../presentation/actions.ts`）と AI との接続（MCP）の
 * 両方から使う。猫を参照できるかは呼び出し側で確かめる。MCP は Next.js（OpenNext）の外で動き
 * `getCloudflareContext()` を使えないため、D1 は引数で受け取る
 */

export const SYMPTOM_HOSPITAL_VISIT_NOT_FOUND_ERROR =
  "関連する通院記録が見つかりませんでした";

export const SYMPTOM_NOT_FOUND_ERROR = "記録が見つかりませんでした";

/** `field` は、エラーのもとになった入力の項目 */
export type SaveSymptomResult =
  { id: string } | { error: string; field?: "hospitalVisitId" };

async function verifyHospitalVisitBelongsToCat(
  hospitalVisitId: string | undefined,
  catId: string,
  d1?: D1Database,
): Promise<boolean> {
  if (hospitalVisitId == null) {
    return true;
  }
  return createHospitalVisitRepository(d1).existsForCat(catId, hospitalVisitId);
}

/** 記録を追加する。関連する通院記録は同じ猫のものに限る */
export async function createSymptom(
  catId: string,
  data: SymptomFormInput,
  actor: RecordActor,
  d1?: D1Database,
): Promise<SaveSymptomResult> {
  if (
    !(await verifyHospitalVisitBelongsToCat(data.hospitalVisitId, catId, d1))
  ) {
    return {
      error: SYMPTOM_HOSPITAL_VISIT_NOT_FOUND_ERROR,
      field: "hospitalVisitId",
    };
  }
  const id = await createSymptomRepository(d1).add(
    catId,
    toSymptomContent(data),
    actor,
  );
  // 確認の後に関連する通院記録が削除された場合は、追加の文の中で断られる
  return id == null
    ? {
        error: SYMPTOM_HOSPITAL_VISIT_NOT_FOUND_ERROR,
        field: data.hospitalVisitId == null ? undefined : "hospitalVisitId",
      }
    : { id };
}

/** 猫の記録を更新する。関連する通院記録は同じ猫のものに限る */
export async function updateSymptom(
  catId: string,
  id: string,
  data: SymptomFormInput,
  actor: RecordActor,
  d1?: D1Database,
): Promise<SaveSymptomResult> {
  if (
    !(await verifyHospitalVisitBelongsToCat(data.hospitalVisitId, catId, d1))
  ) {
    return {
      error: SYMPTOM_HOSPITAL_VISIT_NOT_FOUND_ERROR,
      field: "hospitalVisitId",
    };
  }

  if (
    !(await createSymptomRepository(d1).update(
      catId,
      id,
      toSymptomContent(data),
      actor,
    ))
  ) {
    return { error: SYMPTOM_NOT_FOUND_ERROR };
  }

  // 解消にした症状について、未対応のまま残っている確認通知（`symptom_ongoing`）は
  // もう答える必要がないため完了にする
  if (data.status === "resolved") {
    await createNotificationRepository(d1).completeOngoingSymptomNotifications(
      catId,
      id,
    );
  }
  return { id };
}

/**
 * 猫の症状の記録を論理削除し（削除日時を入れ、一覧・タイムラインから除く）、確認通知を削除する。
 * 投薬・通院記録からの紐付けは外し、それらの記録は残す。
 * 紐付く写真・動画（R2 のオブジェクトと media_assets 行）は消さずに残す。見つからなければ false
 */
export async function deleteSymptom(
  catId: string,
  id: string,
  actor: RecordActor,
  d1?: D1Database,
): Promise<boolean> {
  const repository = createSymptomRepository(d1);
  if (!(await repository.existsForCat(catId, id))) return false;
  return repository.remove(catId, id, actor);
}
