import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { apiAccessLogs, apiTokens, type User, users } from "@/db/schema";
import type { AccessPermissions } from "@/features/external-access/domain/permissionRules";
import { toAccessPermissions } from "@/features/external-access/infrastructure/permissions";
import { hashApiToken } from "../domain/apiToken";

/** 設定の「APIトークン」に表示するトークンと、その権限。トークンのハッシュは画面に渡さない */
export interface ApiTokenSummary {
  id: string;
  name: string;
  /** 使えなくなる日時。期限なしなら null */
  expiresAt: Date | null;
  createdAt: Date;
  /** 最後に使った日時（アクセス履歴の最も新しい日時）。まだ使っていなければ null */
  lastUsedAt: Date | null;
  /** 書き込みを許可しているか。null は、前の版の API（`/api/v1`）だけで使えるトークン */
  canWrite: boolean | null;
  /** 前の版の API のトークンに許可した範囲 */
  permissions: AccessPermissions;
}

// 最も新しい履歴は、トークンごとのインデックスの末尾だけを読んで求める（履歴をすべて読まない）。
// 1 つのテーブルだけの select では drizzle が列の表名を省くため、列は表の別名を付けて書く
const summaryColumns = {
  id: apiTokens.id,
  name: apiTokens.name,
  expiresAt: apiTokens.expiresAt,
  createdAt: apiTokens.createdAt,
  canWrite: apiTokens.canWrite,
  lastUsedAt: sql<number | null>`(
    SELECT max(l.created_at) FROM ${apiAccessLogs} AS l
    WHERE l.api_token_id = ${apiTokens}.id
  )`,
};

function selectApiTokens(d1: D1Database) {
  return getDb(d1)
    .select({ summary: summaryColumns, token: apiTokens })
    .from(apiTokens);
}

function toSummary({
  summary: { lastUsedAt, ...summary },
  token,
}: Awaited<ReturnType<typeof selectApiTokens>>[number]): ApiTokenSummary {
  return {
    ...summary,
    lastUsedAt: lastUsedAt === null ? null : new Date(lastUsedAt * 1000),
    permissions: toAccessPermissions(token),
  };
}

/** ユーザーが発行したトークンの一覧（期限が切れたものを含む）を、新しい順に返す */
export async function listApiTokensForUser(
  userId: string,
  d1: D1Database,
): Promise<ApiTokenSummary[]> {
  const rows = await selectApiTokens(d1)
    .where(eq(apiTokens.userId, userId))
    // created_at は秒単位のため、同じ秒に発行したものは rowid（挿入順）で新しい順に並べる
    .orderBy(desc(apiTokens.createdAt), desc(sql`${apiTokens}.rowid`));
  return rows.map(toSummary);
}

/** ユーザーが発行したトークン。無い・別のユーザーのトークンなら null */
export async function getApiTokenForUser(
  userId: string,
  id: string,
  d1: D1Database,
): Promise<ApiTokenSummary | null> {
  const [row] = await selectApiTokens(d1)
    .where(and(eq(apiTokens.id, id), eq(apiTokens.userId, userId)))
    .limit(1);
  return row ? toSummary(row) : null;
}

/** API のリクエストに付けられたトークンの、ユーザーと許可した範囲 */
export interface ApiTokenAccess {
  id: string;
  userId: string;
  /** トークンを発行したユーザー */
  user: User;
  expiresAt: Date | null;
  /** 書き込みを許可しているか。null は、`/api/v1` だけで使えるトークン（`api_tokens.can_write`） */
  canWrite: boolean | null;
  permissions: AccessPermissions;
}

/**
 * トークンに対応するトークンの行と範囲を返す。無い（削除された）・ユーザーが削除されていれば null。
 * 期限は確かめないため、呼び出し元で `isApiTokenExpired` で確かめること
 */
export async function findApiTokenAccess(
  token: string,
  d1: D1Database,
): Promise<ApiTokenAccess | null> {
  const [row] = await getDb(d1)
    .select({ token: apiTokens, user: users })
    .from(apiTokens)
    .innerJoin(users, eq(apiTokens.userId, users.id))
    .where(
      and(
        eq(apiTokens.tokenHash, await hashApiToken(token)),
        isNull(users.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    return null;
  }
  return {
    id: row.token.id,
    userId: row.token.userId,
    user: row.user,
    expiresAt: row.token.expiresAt,
    canWrite: row.token.canWrite,
    permissions: toAccessPermissions(row.token),
  };
}
