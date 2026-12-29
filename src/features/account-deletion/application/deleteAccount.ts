import type { User } from "@/db/schema";
import {
  areValidSuccessors,
  type HouseholdSuccessor,
} from "@/domain/account-deletion/accountDeletion";
import type { RemovedFiles } from "@/domain/account-deletion/accountDeletionRepository";
import { deleteAuth0Users } from "@/features/auth/infrastructure/auth0Users";
import {
  type DevelopmentLoginEnv,
  isDevelopmentLoginEnabled,
} from "@/features/auth/infrastructure/developmentLogin";
import { requireOidcConfig } from "@/features/auth/infrastructure/oidc";
import {
  deleteMediaObjects,
  type MediaEnv,
} from "@/features/media/infrastructure/storage";
import { deleteRecordExportObjects } from "@/features/record-exports/infrastructure/storage";
import { logError } from "@/features/shared/logError";
import { createAccountDeletionRepository } from "../infrastructure/accountDeletionRepository";
import { getAccountDeletionPlan } from "../infrastructure/queries";

export type AccountDeletionEnv = MediaEnv & DevelopmentLoginEnv;

export type DeleteAccountInput = {
  /** 確かめた内容の版（`AccountDeletionPlan`） */
  version: string;
  /** オーナーを引き継ぐ家ごとに選んだ人 */
  successors: HouseholdSuccessor[];
};

export type DeleteAccountResult =
  | { ok: true }
  | {
      ok: false;
      /**
       * - `changed`：確かめた後に、入っている家やねこが変わった
       * - `successors`：次のオーナーが選ばれていないか、選んだ人がもう家にいない
       * - `unavailable`：ログインの情報（Auth0）を消せなかった
       */
      reason: "changed" | "successors" | "unavailable";
    };

/**
 * アカウントを削除する（#941）。自分だけの家はねこ・記録・写真ごと削除し、ほかのメンバーがいる家は残す。
 * 失敗したときは、CANSHI のデータは何も変わらない
 */
export async function deleteAccount(
  user: Pick<User, "id" | "email">,
  input: DeleteAccountInput,
  env: AccountDeletionEnv,
): Promise<DeleteAccountResult> {
  const plan = await getAccountDeletionPlan(user.id, env.DB);
  if (plan.version !== input.version) {
    return { ok: false, reason: "changed" };
  }
  if (!areValidSuccessors(plan, input.successors)) {
    return { ok: false, reason: "successors" };
  }

  // Auth0 を先に消す。CANSHI のユーザーとはメールアドレスで結びつけているため、この後で失敗しても、
  // 同じメールアドレスでログインし直せば（Auth0 のユーザーは作り直される）元のまま使える。逆の順にすると、
  // 失敗したときに、削除したはずの人のメールアドレスが Auth0 に残る
  if (user.email && !isDevelopmentLoginEnabled(env)) {
    try {
      await deleteAuth0Users(requireOidcConfig(env), user.email);
    } catch (error) {
      logError(
        "アカウントの削除で、Auth0 のユーザーを消せませんでした",
        error,
        {
          userId: user.id,
        },
      );
      return { ok: false, reason: "unavailable" };
    }
  }

  const removed = await createAccountDeletionRepository(env.DB).remove(
    user.id,
    plan.households,
    input.successors,
  );
  if (!removed) {
    return { ok: false, reason: "changed" };
  }
  await deleteRemovedFiles(user.id, removed, env);
  return { ok: true };
}

/**
 * 削除した家・ねこの写真と、記録の出力の zip を消す。アカウントはもう消えていてやり直せないため、
 * 失敗しても削除は成功として扱い、ログだけ残す（R2 に参照されないファイルが残る）
 */
async function deleteRemovedFiles(
  userId: string,
  removed: RemovedFiles,
  env: AccountDeletionEnv,
): Promise<void> {
  const results = await Promise.allSettled([
    deleteMediaObjects(removed.mediaObjectKeys, env),
    deleteRecordExportObjects(removed.recordExportObjectKeys, env),
  ]);
  for (const result of results) {
    if (result.status === "rejected") {
      logError(
        "アカウントの削除の後に、ファイルを消せませんでした",
        result.reason,
        { userId, ...removed },
      );
    }
  }
}
