import { requireUser } from "@/features/auth/presentation/session";
import type { RecordContributions } from "../domain/contributor";
import {
  listRecordContributors,
  type RecordContributorRef,
} from "../infrastructure/queries";

/**
 * ログイン中のユーザーが見る、種類の混ざった記録の作成・編集した人と履歴を返す。キーは
 * `recordContributorKey`。記録を参照できることは、呼び出し元で確かめておくこと
 */
export async function loadRecordContributorsByRef(
  refs: readonly RecordContributorRef[],
): Promise<Map<string, RecordContributions>> {
  if (refs.length === 0) {
    return new Map();
  }
  const user = await requireUser();
  return listRecordContributors(refs, user.id);
}
