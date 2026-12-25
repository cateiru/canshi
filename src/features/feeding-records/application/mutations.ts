import type { RecordActor } from "@/db/schema";
import {
  completesFeedingNotifications,
  feedingRecordFoodProductIds,
  toFeedingRecordContent,
} from "../domain/feedingRecord";
import type { FeedingRecordFormInput } from "../domain/schema";
import { createFeedingRecordRepository } from "../infrastructure/feedingRecordRepository";
import { listFeedingRecordItemRows } from "../infrastructure/queries";

/*
 * ごはん記録の保存（ユースケース）。画面（`../presentation/actions.ts`）と AI との接続（MCP）の
 * 両方から使う。猫を参照できるかは呼び出し側で確かめる。MCP は Next.js（OpenNext）の外で動き
 * `getCloudflareContext()` を使えないため、D1 は引数で受け取る
 */

/** 商品を選び直せば保存できるときは、`field` に明細（`items`）を入れる */
type SaveFeedingRecordError = { error: string; field?: "items" };

export type SaveFeedingRecordResult = { id: string } | SaveFeedingRecordError;

/** 保存する猫。家は参照できるかを確かめた時点のもの */
type FeedingRecordCat = { id: string; householdId: string | null };

const HOUSEHOLD_CHANGED_ERROR =
  "ねこの家が変わったため保存できませんでした。もう一度やり直してください";

/**
 * リポジトリの文の中の確認で保存されなかった理由。商品を読み直して中身を作れなければその理由
 * （確認の後に商品が保管庫へ移されたなど）、作れれば猫の家が変わったとみなす
 */
function saveFailure(
  rebuilt: ReturnType<typeof toFeedingRecordContent>,
): SaveFeedingRecordError {
  return "error" in rebuilt
    ? { error: rebuilt.error, field: "items" }
    : { error: HOUSEHOLD_CHANGED_ERROR };
}

/** 記録を追加する。明細の商品は猫の家の商品に限り、保管庫の商品は選べない */
export async function createFeedingRecord(
  cat: FeedingRecordCat,
  data: FeedingRecordFormInput,
  actor: RecordActor,
  d1?: D1Database,
): Promise<SaveFeedingRecordResult> {
  const repository = createFeedingRecordRepository(d1);
  const householdId = cat.householdId;
  const buildContent = async () =>
    toFeedingRecordContent(
      data,
      await repository.findFoodProducts(feedingRecordFoodProductIds(data)),
      householdId,
    );
  const built = await buildContent();
  if ("error" in built) {
    return { error: built.error, field: "items" };
  }
  // 家のない猫は商品を選べないため、ここには来ない（型を絞るための確認）
  if (householdId == null) {
    return { error: HOUSEHOLD_CHANGED_ERROR };
  }

  const id = await repository.addWhileCatInHousehold(
    cat.id,
    householdId,
    built.content,
    completesFeedingNotifications(built.content.occurredAt),
    actor,
  );
  if (id == null) {
    return saveFailure(await buildContent());
  }
  return { id };
}

/**
 * 猫の記録を更新する。明細の商品は猫の家の商品に限る。保管庫の商品は、記録がもともと使っているものだけ残せる
 */
export async function updateFeedingRecord(
  cat: FeedingRecordCat,
  id: string,
  data: FeedingRecordFormInput,
  actor: RecordActor,
  d1?: D1Database,
): Promise<SaveFeedingRecordResult> {
  const repository = createFeedingRecordRepository(d1);
  const occurredAt = await repository.findOccurredAtForCat(cat.id, id);
  if (occurredAt == null) {
    return { error: "記録が見つかりませんでした" };
  }

  const householdId = cat.householdId;
  const buildContent = async () =>
    toFeedingRecordContent(
      data,
      await repository.findFoodProducts(feedingRecordFoodProductIds(data)),
      householdId,
      (await listFeedingRecordItemRows(id, d1)).map(
        (item) => item.foodProductId,
      ),
    );
  const built = await buildContent();
  if ("error" in built) {
    return { error: built.error, field: "items" };
  }
  // 参照できる猫は必ず家に所属している（型を絞るための確認）
  if (householdId == null) {
    return { error: HOUSEHOLD_CHANGED_ERROR };
  }

  const updated = await repository.updateWhileCatInHousehold(
    cat.id,
    householdId,
    id,
    built.content,
    // 日時を変えたときは、その日時に記録したのと同じく通知を完了にする（先の日時から今以前に
    // 直したときなど）。量などだけを直したときは、過去の記録の修正で今の通知を完了にしないよう
    // 何もしない
    built.content.occurredAt.getTime() !== occurredAt.getTime() &&
      completesFeedingNotifications(built.content.occurredAt),
    actor,
  );
  if (!updated) {
    return saveFailure(await buildContent());
  }
  return { id };
}

/** 猫のごはん記録を論理削除する（削除日時を入れ、一覧・タイムライン・集計から除く。明細は残す）。見つからなければ false */
export async function deleteFeedingRecord(
  catId: string,
  id: string,
  actor: RecordActor,
  d1?: D1Database,
): Promise<boolean> {
  return createFeedingRecordRepository(d1).remove(catId, id, actor);
}
