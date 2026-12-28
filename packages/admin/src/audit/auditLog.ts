import type { AccessIdentity } from "./accessIdentity";

/**
 * 管理画面の書き込みの操作の記録（監査ログ）。
 *
 * D1 には書かず、`event` を付けたオブジェクト 1 つを console に出す。Workers Logs に構造化ログとして残るほか、
 * Tail Worker（`packages/log-forwarder`）が構造化イベントとして Mackerel のログに送る。Mackerel のログの
 * 検索画面では、本文の `event` が `admin.audit` のものに絞り込み、`actor`・`action` などのキーでも絞り込める
 */

/** 監査ログの本文の `event`。Mackerel で監査ログだけに絞り込むときに使う */
export const AUDIT_EVENT = "admin.audit";

/** 操作の種類 */
export type AuditAction =
  | "user.role.update"
  | "user.sessions.delete"
  | "household.member.add"
  | "household.member.remove"
  | "catalog_food_product.create"
  | "catalog_food_product.update"
  | "catalog_food_product.delete"
  | "inquiry.reply"
  | "inquiry.close"
  | "announcement.send";

/** 操作の対象の ID */
export type AuditTarget = {
  userId?: string;
  householdId?: string;
  productId?: string;
  inquiryId?: string;
  announcementId?: string;
};

/** 操作の内容（変えた権限・結果など）。個人情報・入力した本文は入れない */
export type AuditDetails = Record<string, string | number | boolean | null>;

/** API のハンドラーが記録する、操作の種類・対象・内容 */
export type AuditEntry = {
  action: AuditAction;
  target: AuditTarget;
  details?: AuditDetails;
};

export type AuditRecord = {
  event: typeof AUDIT_EVENT;
  /** 操作を受け付けた日時（ISO 8601） */
  at: string;
  /**
   * 操作の種類。API のどのハンドラーにも届かなかった送信（ほかのサイトからの送信として断ったもの・
   * 存在しない API）は null
   */
  action: AuditAction | null;
  /** 操作した人（Access で認証した人のメールアドレス）。分からなければ null */
  actor: string | null;
  /** サービストークンで操作したときの、サービストークンの Client ID */
  actorServiceToken?: string;
  /** 操作した人が分からなかった理由（`AccessIdentity` の `reason`） */
  actorError?: string;
  target: AuditTarget;
  details: AuditDetails;
  method: string;
  path: string;
  /** 応答のステータス。400 以上は、断った・失敗した操作 */
  status: number;
};

export function buildAuditRecord(input: {
  startedAt: Date;
  identity: AccessIdentity;
  entry: AuditEntry | undefined;
  method: string;
  path: string;
  status: number;
}): AuditRecord {
  const { identity, entry } = input;
  return {
    event: AUDIT_EVENT,
    at: input.startedAt.toISOString(),
    action: entry?.action ?? null,
    actor: identity.ok ? identity.email : null,
    ...(identity.ok && identity.serviceTokenClientId
      ? { actorServiceToken: identity.serviceTokenClientId }
      : {}),
    ...(identity.ok
      ? {}
      : {
          actorError: identity.detail
            ? `${identity.reason}:${identity.detail}`
            : identity.reason,
        }),
    target: entry?.target ?? {},
    details: entry?.details ?? {},
    method: input.method,
    path: input.path,
    status: input.status,
  };
}

/**
 * 監査ログを console に出す。オブジェクトを 1 つだけ渡す（Workers Logs ではキーで検索でき、Tail Worker は
 * 構造化イベントとして送る）。断った・失敗した操作（400 以上）は WARN にして、Mackerel のログの検索画面の
 * 既定の絞り込み（ERROR・WARN）でも見えるようにする
 */
export function writeAuditLog(record: AuditRecord): void {
  if (record.status >= 400) {
    console.warn(record);
  } else {
    console.info(record);
  }
}
