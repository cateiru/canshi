/*
 * アカウントの削除（#941）の規則。ユーザーが入っている家は、ほかのメンバーがいるかどうかと、
 * オーナーかどうかで、扱いが決まる
 */

export const ACCOUNT_DELETION_ACTIONS = [
  "delete",
  "transfer",
  "leave",
] as const;

/**
 * アカウントを削除したときの、入っている家の扱い。この順に見せる
 *
 * - `delete`：ほかに誰もいない家。ねこと記録ごと削除する
 * - `transfer`：ほかのメンバーがいて、自分がオーナーの家。選んだ人がオーナーを引き継ぐ
 * - `leave`：ほかの人がオーナーの家。メンバーから外れるだけで、家は残る
 */
export type AccountDeletionAction = (typeof ACCOUNT_DELETION_ACTIONS)[number];

/** 次のオーナーに選べる人（家のメンバー） */
export type AccountDeletionSuccessor = {
  userId: string;
  name: string;
  iconMediaAssetId: string | null;
  role: "owner" | "member";
  joinedAt: Date;
};

export type AccountDeletionHousehold = {
  id: string;
  name: string;
  action: AccountDeletionAction;
  /** 一緒に削除されるねこ。`delete` のときだけ入る */
  cats: { id: string; name: string }[];
  /** 次のオーナーに選べる人。`transfer` のときだけ入る */
  successorCandidates: AccountDeletionSuccessor[];
};

/** アカウントを削除すると何が起きるか。削除する前に見せて、確かめてもらう */
export type AccountDeletionPlan = {
  /** `delete`・`transfer`・`leave` の順 */
  households: AccountDeletionHousehold[];
  /**
   * 確かめた内容を表す値。削除するときに送り返してもらい、今の内容と違えば（家族が増えた・ねこが
   * 登録されたなど）、削除せずに確かめ直してもらう
   */
  version: string;
};

/** 家を引き継ぐ人。`transfer` の家ごとに 1 人を選ぶ */
export type HouseholdSuccessor = { householdId: string; userId: string };

/** 家の扱いを決める。オーナーがいない家（以前のデータ）に 1 人だけ残っているときも、その家ごと削除する */
export function accountDeletionAction(membership: {
  role: "owner" | "member";
  hasOtherMembers: boolean;
}): AccountDeletionAction {
  if (!membership.hasOtherMembers) {
    return "delete";
  }
  return membership.role === "owner" ? "transfer" : "leave";
}

/** 家を扱いの順に並べ、確かめた内容の版を付ける */
export async function toAccountDeletionPlan(
  households: readonly AccountDeletionHousehold[],
): Promise<AccountDeletionPlan> {
  return {
    households: ACCOUNT_DELETION_ACTIONS.flatMap((action) =>
      households.filter((household) => household.action === action),
    ),
    version: await planVersion(households),
  };
}

/** 家・その扱い・削除されるねこから作る。名前の変更では変えない */
async function planVersion(
  households: readonly AccountDeletionHousehold[],
): Promise<string> {
  const content = households
    .map(({ id, action, cats }) => [
      id,
      action,
      ...cats.map((cat) => cat.id).sort(),
    ])
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(content)),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/** 引き継ぐ人が、`transfer` の家ごとに 1 人ずつ、選べる人の中から選ばれているか */
export function areValidSuccessors(
  { households }: Pick<AccountDeletionPlan, "households">,
  successors: readonly HouseholdSuccessor[],
): boolean {
  const transfers = households.filter(({ action }) => action === "transfer");
  return (
    successors.length === transfers.length &&
    transfers.every(({ id, successorCandidates }) => {
      const chosen = successors.filter(({ householdId }) => householdId === id);
      return (
        chosen.length === 1 &&
        successorCandidates.some(({ userId }) => userId === chosen[0].userId)
      );
    })
  );
}

/** 記録の作成・編集の履歴に名前が残らないユーザーの行に入れる名前 */
export const DELETED_USER_NAME = "退会したユーザー";
