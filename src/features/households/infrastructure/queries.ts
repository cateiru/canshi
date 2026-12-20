import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  type SQLWrapper,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import {
  cats,
  householdInvitations,
  householdMembers,
  households,
  users,
} from "@/db/schema";

/**
 * ユーザーが参照できる猫（所属する家の猫）の ID を返すサブクエリ。
 * `inArray(table.catId, accessibleCatIdsQuery(db, userId))` のように、
 * 猫に紐付くテーブルをユーザーの猫に絞り込むときに使う。
 * `userId` には、外側のクエリのユーザーの列も渡せる
 */
export function accessibleCatIdsQuery(
  db: ReturnType<typeof getDb>,
  userId: string | SQLWrapper,
) {
  return db
    .select({ id: cats.id })
    .from(cats)
    .innerJoin(
      householdMembers,
      eq(cats.householdId, householdMembers.householdId),
    )
    .where(eq(householdMembers.userId, userId));
}

/**
 * ユーザーが所属する家の ID を返すサブクエリ。家についての通知（`notifications.household_id`）
 * のように、家に属するデータの絞り込みに使う。`userId` には、外側のクエリのユーザーの列も渡せる
 */
export function accessibleHouseholdIdsQuery(
  db: ReturnType<typeof getDb>,
  userId: string | SQLWrapper,
) {
  return db
    .select({ id: householdMembers.householdId })
    .from(householdMembers)
    .where(eq(householdMembers.userId, userId));
}

/**
 * `userId` が家のメンバーであるときだけ真になる条件。読んでから書く方式だと、判定と書き込みの間に
 * 家から外された場合に書き込みが通ってしまうため、INSERT ... SELECT・UPDATE・DELETE の WHERE に
 * 含めて 1 文で判定する。`householdId` には家の ID か、書き込む行の家の列を渡す
 */
export function isHouseholdMemberCondition(
  householdId: string | SQLWrapper,
  userId: string,
) {
  return sql`EXISTS (
    SELECT 1 FROM ${householdMembers} AS member
    WHERE member.household_id = ${householdId}
      AND member.user_id = ${userId}
  )`;
}

/**
 * 家の猫の ID を返すサブクエリ。支出記録のように家に属する記録で、関連する猫・通院記録を
 * 同じ家のものに絞り込むときに使う（ユーザーが家に所属していることは呼び出し元で確認する）
 */
export function householdCatIdsQuery(
  db: ReturnType<typeof getDb>,
  householdId: string,
) {
  return db
    .select({ id: cats.id })
    .from(cats)
    .where(eq(cats.householdId, householdId));
}

/**
 * ユーザーが所属する家と、その家での権限（`role`）を所属した順に返す。今は
 * 1 ユーザー 1 家の運用だが、複数の家に所属することもスキーマ上は許容している
 */
export async function listHouseholdsForUser(userId: string, d1?: D1Database) {
  const db = getDb(d1);
  return db
    .select({
      id: households.id,
      name: households.name,
      role: householdMembers.role,
    })
    .from(householdMembers)
    .innerJoin(households, eq(householdMembers.householdId, households.id))
    .where(eq(householdMembers.userId, userId))
    .orderBy(asc(householdMembers.createdAt), asc(households.id));
}

/**
 * ユーザーが所属する家を、メンバーと猫の人数・頭数とあわせて所属した順に返す
 * （設定の「家の設定」の一覧に使う）
 */
export async function listHouseholdSummariesForUser(
  userId: string,
  d1?: D1Database,
) {
  const db = getDb(d1);
  return db
    .select({
      id: households.id,
      name: households.name,
      role: householdMembers.role,
      memberCount: sql<number>`(
        SELECT COUNT(*) FROM ${householdMembers} AS m
        WHERE m.household_id = ${households.id}
      )`,
      catCount: sql<number>`(
        SELECT COUNT(*) FROM ${cats} AS c
        WHERE c.household_id = ${households.id}
      )`,
    })
    .from(householdMembers)
    .innerJoin(households, eq(householdMembers.householdId, households.id))
    .where(eq(householdMembers.userId, userId))
    .orderBy(asc(householdMembers.createdAt), asc(households.id));
}

/** ユーザーが所属する家であれば、家とその家での権限を返す。所属していなければ null */
export async function getHouseholdForUser(
  userId: string,
  householdId: string,
  d1?: D1Database,
) {
  const db = getDb(d1);
  const [row] = await db
    .select({
      id: households.id,
      name: households.name,
      role: householdMembers.role,
    })
    .from(householdMembers)
    .innerJoin(households, eq(householdMembers.householdId, households.id))
    .where(
      and(
        eq(householdMembers.householdId, householdId),
        eq(householdMembers.userId, userId),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * 2 人のユーザーが同じ家に所属していれば true。同じユーザーどうしは、家に所属していなくても true。
 * ユーザーのアイコン画像を見せてよい相手（本人と、同じ家のメンバー）の判定に使う
 */
export async function sharesHousehold(
  userId: string,
  otherUserId: string,
  d1?: D1Database,
) {
  if (userId === otherUserId) {
    return true;
  }
  const db = getDb(d1);
  const other = alias(householdMembers, "other_members");
  const [row] = await db
    .select({ householdId: householdMembers.householdId })
    .from(householdMembers)
    .innerJoin(other, eq(householdMembers.householdId, other.householdId))
    .where(
      and(eq(householdMembers.userId, userId), eq(other.userId, otherUserId)),
    )
    .limit(1);
  return row != null;
}

/**
 * `otherUserIds` のうち、ユーザーと同じ家に所属している（ユーザー自身を含む）ユーザーの ID。
 * `sharesHousehold` を複数のユーザーにまとめて行うもので、アイコン画像を見せてよい相手の判定に使う
 */
export async function listUserIdsSharingHousehold(
  userId: string,
  otherUserIds: readonly string[],
  d1?: D1Database,
): Promise<Set<string>> {
  const result = new Set<string>();
  const others = [...new Set(otherUserIds)].filter((id) => {
    if (id === userId) {
      result.add(id);
      return false;
    }
    return true;
  });
  const db = getDb(d1);
  const other = alias(householdMembers, "other_members");
  for (const ids of chunkForBoundParameters(others, 1)) {
    const rows = await db
      .selectDistinct({ userId: other.userId })
      .from(householdMembers)
      .innerJoin(other, eq(householdMembers.householdId, other.householdId))
      .where(
        and(eq(householdMembers.userId, userId), inArray(other.userId, ids)),
      );
    for (const row of rows) {
      result.add(row.userId);
    }
  }
  return result;
}

/** 家のメンバーを、オーナーを先頭に所属した順で返す */
export async function listHouseholdMembers(
  householdId: string,
  d1?: D1Database,
) {
  const db = getDb(d1);
  return db
    .select({
      userId: users.id,
      name: users.name,
      iconMediaAssetId: users.iconMediaAssetId,
      role: householdMembers.role,
      joinedAt: householdMembers.createdAt,
    })
    .from(householdMembers)
    .innerJoin(users, eq(householdMembers.userId, users.id))
    .where(eq(householdMembers.householdId, householdId))
    .orderBy(
      sql`CASE WHEN ${householdMembers.role} = 'owner' THEN 0 ELSE 1 END`,
      asc(householdMembers.createdAt),
      asc(users.id),
    );
}

/** 家の猫の頭数。家を削除できるか（猫がいないか）の判定に使う */
export async function countHouseholdCats(householdId: string, d1?: D1Database) {
  const db = getDb(d1);
  const [row] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(cats)
    .where(eq(cats.householdId, householdId));
  return row?.count ?? 0;
}

/** ユーザーが参照できる猫（所属する家の猫）の一覧。新しく登録した順 */
export async function listCatsForUser(userId: string, d1?: D1Database) {
  const db = getDb(d1);
  const rows = await db
    .select({ cat: cats })
    .from(cats)
    .innerJoin(
      householdMembers,
      eq(cats.householdId, householdMembers.householdId),
    )
    .where(eq(householdMembers.userId, userId))
    .orderBy(desc(cats.createdAt));
  return rows.map((row) => row.cat);
}

/** ユーザーが参照できる猫であれば返す。存在しない・別の家の猫なら null */
export async function getCatForUser(
  userId: string,
  catId: string,
  d1?: D1Database,
) {
  const db = getDb(d1);
  const [row] = await db
    .select({ cat: cats })
    .from(cats)
    .innerJoin(
      householdMembers,
      eq(cats.householdId, householdMembers.householdId),
    )
    .where(and(eq(cats.id, catId), eq(householdMembers.userId, userId)))
    .limit(1);
  return row?.cat ?? null;
}

/** 家の招待のうち、まだ使われておらず期限内のものを新しい順に返す（家の設定の一覧に使う） */
export async function listPendingHouseholdInvitations(
  householdId: string,
  d1?: D1Database,
) {
  const db = getDb(d1);
  return (
    db
      .select({
        id: householdInvitations.id,
        createdByName: users.name,
        expiresAt: householdInvitations.expiresAt,
        createdAt: householdInvitations.createdAt,
      })
      .from(householdInvitations)
      .innerJoin(users, eq(householdInvitations.createdByUserId, users.id))
      .where(
        and(
          eq(householdInvitations.householdId, householdId),
          isNull(householdInvitations.acceptedByUserId),
          gt(householdInvitations.expiresAt, new Date()),
        ),
      )
      // `created_at` は秒単位のため、同じ秒に発行した招待は rowid（挿入順に増える）で
      // 新しい順に並べる。`id` はランダムな UUID のため発行順にならない
      .orderBy(
        desc(householdInvitations.createdAt),
        desc(sql`${householdInvitations}.rowid`),
      )
  );
}
