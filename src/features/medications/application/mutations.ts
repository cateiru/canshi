import type { RecordActor } from "@/db/schema";
import { toMedicationContent } from "@/domain/medications/medication";
import type { MedicationFormInput } from "@/domain/medications/schema";
import { createHospitalVisitRepository } from "@/features/hospital-visits/infrastructure/hospitalVisitRepository";
import { getNaiveUtcNow } from "@/features/shared/datetime";
import { createSymptomRepository } from "@/features/symptoms/infrastructure/symptomRepository";
import { createMedicationRepository } from "../infrastructure/medicationRepository";

/*
 * 服薬予定の保存（ユースケース）。猫を参照できるかは呼び出し側で確かめる。
 * ほかの記録の mutations と揃えて、D1 は引数でも受け取れるようにする
 */

export const MEDICATION_REFERENCE_NOT_FOUND_ERROR =
  "関連する症状・通院記録が見つかりませんでした";

type MedicationReference = "symptomId" | "hospitalVisitId";

/** `field` は、エラーのもとになった入力の項目 */
export type SaveMedicationResult =
  { id: string } | { error: string; field?: MedicationReference };

/** 関連する症状・通院記録のうち、この猫のものでない項目を返す。どちらも問題なければ null */
async function findInvalidReference(
  refs: { [Field in MedicationReference]?: string },
  catId: string,
  d1: D1Database,
): Promise<MedicationReference | null> {
  if (
    refs.symptomId != null &&
    !(await createSymptomRepository(d1).existsForCat(catId, refs.symptomId))
  ) {
    return "symptomId";
  }
  if (
    refs.hospitalVisitId != null &&
    !(await createHospitalVisitRepository(d1).existsForCat(
      catId,
      refs.hospitalVisitId,
    ))
  ) {
    return "hospitalVisitId";
  }
  return null;
}

/**
 * 服薬予定を追加し、その ID を返す。関連する症状・通院記録がこの猫のものでなければ
 * 追加せずにエラーを返す
 */
export async function createMedication(
  catId: string,
  data: MedicationFormInput,
  actor: RecordActor,
  d1: D1Database,
): Promise<SaveMedicationResult> {
  const invalid = await findInvalidReference(data, catId, d1);
  if (invalid) {
    return { error: MEDICATION_REFERENCE_NOT_FOUND_ERROR, field: invalid };
  }
  const id = await createMedicationRepository(d1).add(
    catId,
    toMedicationContent(data),
    actor,
  );
  // 確認の後に関連する症状・通院記録が削除された場合は、追加の文の中で断られる
  return id == null
    ? {
        error: MEDICATION_REFERENCE_NOT_FOUND_ERROR,
        field: (["symptomId", "hospitalVisitId"] as const).find(
          (field) => data[field] != null,
        ),
      }
    : { id };
}

/**
 * 猫の服薬予定を更新する。関連する症状・通院記録がこの猫のものでなければ
 * 更新せずにエラーを、服薬予定が見つからなければ null を返す
 */
export async function updateMedication(
  catId: string,
  id: string,
  data: MedicationFormInput,
  actor: RecordActor,
  d1: D1Database,
): Promise<SaveMedicationResult | null> {
  const invalid = await findInvalidReference(data, catId, d1);
  if (invalid) {
    return { error: MEDICATION_REFERENCE_NOT_FOUND_ERROR, field: invalid };
  }
  const updated = await createMedicationRepository(d1).update(
    catId,
    id,
    toMedicationContent(data),
    actor,
  );
  return updated ? { id } : null;
}

/**
 * 猫の服薬予定を、投薬実績ごと論理削除する（削除日時を入れ、一覧・タイムラインから除く）。
 * 紐付く写真（R2 のオブジェクトと media_assets 行）は消さずに残す。見つからなければ false
 */
export async function deleteMedication(
  catId: string,
  id: string,
  actor: RecordActor,
  d1: D1Database,
): Promise<boolean> {
  const repository = createMedicationRepository(d1);
  if (!(await repository.existsForCat(catId, id))) return false;
  return repository.remove(catId, id, actor);
}

/**
 * 服薬予定を手動で服薬歴に移す（`archived` が true）、または服薬予定に戻す（false）
 */
export async function setMedicationArchived(
  catId: string,
  id: string,
  archived: boolean,
  actor: RecordActor,
  d1: D1Database,
): Promise<void> {
  // 発生日時と同じく、JST の見た目の数字を UTC として保存する（src/features/shared/datetime.ts）
  await createMedicationRepository(d1).setArchivedAt(
    catId,
    id,
    archived ? getNaiveUtcNow() : null,
    actor,
  );
}
