import { asc, eq, inArray } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import { cats, householdMembers, households } from "@/db/schema";
import { listHouseholdMembersByHouseholds } from "@/features/households/infrastructure/queries";
import {
  type AccountDeletionPlan,
  accountDeletionAction,
  toAccountDeletionPlan,
} from "../domain/accountDeletion";

/** ユーザーがアカウントを削除すると、入っている家がどうなるか */
export async function getAccountDeletionPlan(
  userId: string,
  d1?: D1Database,
): Promise<AccountDeletionPlan> {
  const memberships = await getDb(d1)
    .select({
      id: households.id,
      name: households.name,
      role: householdMembers.role,
    })
    .from(householdMembers)
    .innerJoin(households, eq(households.id, householdMembers.householdId))
    .where(eq(householdMembers.userId, userId))
    .orderBy(asc(householdMembers.createdAt), asc(households.id));
  const members = await listHouseholdMembersByHouseholds(
    memberships.map(({ id }) => id),
    d1,
  );
  const withActions = memberships.map(({ id, name, role }) => {
    const others = (members.get(id) ?? []).filter(
      (member) => member.userId !== userId,
    );
    return {
      id,
      name,
      others,
      action: accountDeletionAction({
        role,
        hasOtherMembers: others.length > 0,
      }),
    };
  });
  const deletedCats = await listCatsOfHouseholds(
    withActions.filter(({ action }) => action === "delete").map(({ id }) => id),
    d1,
  );
  return toAccountDeletionPlan(
    withActions.map(({ id, name, others, action }) => ({
      id,
      name,
      action,
      cats: deletedCats.get(id) ?? [],
      successorCandidates:
        action === "transfer"
          ? others.map(({ userId, name, iconMediaAssetId }) => ({
              userId,
              name,
              iconMediaAssetId,
            }))
          : [],
    })),
  );
}

/** 家の ID → ねこ（メモリーへ移したねこを含む。登録した順） */
async function listCatsOfHouseholds(
  householdIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, { id: string; name: string }[]>> {
  const byHousehold = new Map<string, { id: string; name: string }[]>();
  for (const ids of chunkForBoundParameters(householdIds)) {
    const rows = await getDb(d1)
      .select({ id: cats.id, name: cats.name, householdId: cats.householdId })
      .from(cats)
      .where(inArray(cats.householdId, ids))
      .orderBy(asc(cats.createdAt), asc(cats.id));
    for (const { householdId, ...cat } of rows) {
      if (householdId !== null) {
        byHousehold.set(householdId, [
          ...(byHousehold.get(householdId) ?? []),
          cat,
        ]);
      }
    }
  }
  return byHousehold;
}
