import { and, asc, desc, eq, inArray, isNull, lte, or } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import {
  beyond,
  type RecordPage,
  type RecordPageRequest,
} from "@/db/recordPages";
import {
  type Notification,
  type NotificationSettings,
  notificationSettings,
  notifications,
} from "@/db/schema";
import {
  DEFAULT_SHAMPOO_ELAPSED_MONTHS,
  DEFAULT_WEIGHT_MEASUREMENT_DAYS,
} from "../domain/defaults";
import type { ResolvedNotificationSettings } from "../domain/rules";
import {
  ACCESSIBLE_NOTIFICATIONS_CONDITION_PARAMETERS,
  accessibleNotificationsCondition,
} from "./access";

type Db = ReturnType<typeof getDb>;

/**
 * 猫ごとの通知設定を、`notification_settings` の行が無い種類・掃除対象について
 * 既定値で埋めて返す
 */
export async function getResolvedSettingsForCat(
  catId: string,
  cleaningTargetIds: string[],
  d1?: D1Database,
): Promise<ResolvedNotificationSettings> {
  const rows = await listNotificationSettingsByCatIds([catId], d1);
  return resolveNotificationSettings(rows, cleaningTargetIds);
}

/** 猫たちの `notification_settings` の行。猫を参照できるかは、呼び出し側で確かめる */
export async function listNotificationSettingsByCatIds(
  catIds: readonly string[],
  d1?: D1Database,
): Promise<NotificationSettings[]> {
  const db = getDb(d1);
  const chunks: NotificationSettings[][] = [];
  for (const ids of chunkForBoundParameters([...new Set(catIds)])) {
    chunks.push(
      await db
        .select()
        .from(notificationSettings)
        .where(inArray(notificationSettings.catId, ids)),
    );
  }
  return chunks.flat();
}

/** 1 匹の猫の `notification_settings` の行を、既定値で埋めた設定にする */
export function resolveNotificationSettings(
  rows: readonly NotificationSettings[],
  cleaningTargetIds: readonly string[],
): ResolvedNotificationSettings {
  const byKind = new Map<string, NotificationSettings>();
  const byCleaningTarget = new Map<string, NotificationSettings>();
  for (const row of rows) {
    if (row.kind === "cleaning_due" && row.referenceId) {
      byCleaningTarget.set(row.referenceId, row);
    } else {
      byKind.set(row.kind, row);
    }
  }

  return {
    birthdayYearly: {
      isEnabled: byKind.get("birthday_yearly")?.isEnabled ?? true,
    },
    birthdayHalfYear: {
      isEnabled: byKind.get("birthday_half_year")?.isEnabled ?? true,
    },
    daysMilestone: {
      isEnabled: byKind.get("days_milestone")?.isEnabled ?? true,
    },
    shampooElapsed: {
      isEnabled: byKind.get("shampoo_elapsed")?.isEnabled ?? true,
      months:
        byKind.get("shampoo_elapsed")?.params?.months ??
        DEFAULT_SHAMPOO_ELAPSED_MONTHS,
    },
    weightMeasurement: {
      isEnabled: byKind.get("weight_measurement")?.isEnabled ?? true,
      days:
        byKind.get("weight_measurement")?.params?.days ??
        DEFAULT_WEIGHT_MEASUREMENT_DAYS,
    },
    cleaningDue: new Map(
      cleaningTargetIds.map((id) => [
        id,
        { isEnabled: byCleaningTarget.get(id)?.isEnabled ?? true },
      ]),
    ),
    symptomOngoing: {
      isEnabled: byKind.get("symptom_ongoing")?.isEnabled ?? true,
    },
  };
}

/** 通知一覧の絞り込み。ユーザーが参照できる猫（所属する家の猫）の通知だけを返す */
export type NotificationFilter = {
  userId: string;
  /**
   * 猫で絞り込む。絞り込んだときは、家についての通知（`household_id` を持つもの）と
   * ユーザーについての通知（`user_id` を持つもの）は含めない
   */
  catId?: string;
};

/** 未対応（`listPendingNotifications`）か、対応済み（`listResolvedNotifications`）か */
export type NotificationState = "pending" | "resolved";

/** 未対応の通知に一致する条件。`src/features/notifications/domain/status.ts` の `isNotificationPending` と同じ判定 */
function pendingCondition(now: Date) {
  return or(
    eq(notifications.status, "pending"),
    and(
      eq(notifications.status, "snoozed"),
      lte(notifications.snoozedUntil, now),
    ),
  );
}

/** 絞り込みと、未対応・対応済みの条件。対応済みに、まだ期日の来ていない延期した通知は含めない */
function listCondition(
  db: Db,
  state: NotificationState,
  now: Date,
  { userId, catId }: NotificationFilter,
) {
  return and(
    accessibleNotificationsCondition(db, userId),
    state === "pending"
      ? pendingCondition(now)
      : inArray(notifications.status, ["done", "dismissed"] as const),
    catId ? eq(notifications.catId, catId) : undefined,
  );
}

/**
 * 未対応（`pending`、または `snoozed` で `snoozedUntil` が到来済み）の通知一覧。
 * `src/features/notifications/domain/status.ts` の `isNotificationPending` と同じ判定を SQL で行う
 */
export async function listPendingNotifications(
  now: Date,
  filter: NotificationFilter,
  d1?: D1Database,
) {
  const db = getDb(d1);
  return db
    .select()
    .from(notifications)
    .where(listCondition(db, "pending", now, filter))
    .orderBy(desc(notifications.dueAt));
}

/** 通知センターの「対応済み」に表示する最大件数。これより前に対応した通知は表示しない */
export const RESOLVED_NOTIFICATIONS_LIMIT = 50;

/**
 * 対応済み（`done`・`dismissed`）の通知一覧。直近に対応したものから並べ、
 * `RESOLVED_NOTIFICATIONS_LIMIT` 件までを返す
 */
export async function listResolvedNotifications(
  filter: NotificationFilter,
  d1?: D1Database,
) {
  const db = getDb(d1);
  return db
    .select()
    .from(notifications)
    .where(listCondition(db, "resolved", new Date(), filter))
    .orderBy(desc(notifications.updatedAt))
    .limit(RESOLVED_NOTIFICATIONS_LIMIT);
}

/** 一覧の並べる日時。未対応は対応する日、対応済みは対応した日時 */
function sortedAt(state: NotificationState) {
  return state === "pending" ? notifications.dueAt : notifications.updatedAt;
}

/** 通知を並べる日時。`listNotificationPage` のカーソルに使う */
export function notificationSortedAt(
  state: NotificationState,
  { dueAt, updatedAt }: Notification,
): Date {
  return state === "pending" ? dueAt : updatedAt;
}

/** 未対応・対応済みの通知の 1 ページ。並べる日時の新しい順（同じ日時なら ID の順） */
export async function listNotificationPage(
  state: NotificationState,
  now: Date,
  filter: NotificationFilter,
  { direction, cursor, size }: Omit<RecordPageRequest, "range">,
  d1?: D1Database,
): Promise<RecordPage<Notification>> {
  const db = getDb(d1);
  const isNext = direction === "next";
  const order = isNext ? desc : asc;
  const position = { at: sortedAt(state), id: notifications.id };
  const condition = listCondition(db, state, now, filter);
  const [rows, opposite] = await Promise.all([
    // 1 件多く読み、続きがあるかを確かめる
    db
      .select()
      .from(notifications)
      .where(
        and(
          condition,
          cursor ? beyond(position, cursor, isNext ? "<" : ">") : undefined,
        ),
      )
      .orderBy(order(position.at), order(position.id))
      .limit(size + 1),
    // 読む向きと反対側に、通知が残っているか
    cursor
      ? db
          .select({ id: notifications.id })
          .from(notifications)
          .where(and(condition, beyond(position, cursor, isNext ? ">=" : "<=")))
          .limit(1)
      : [],
  ]);
  const hasMore = rows.length > size;
  const hasOpposite = opposite.length > 0;
  const items = rows.slice(0, size);
  return {
    items: isNext ? items : items.reverse(),
    hasPreviousPage: isNext ? hasOpposite : hasMore,
    hasNextPage: isNext ? hasMore : hasOpposite,
  };
}

/** 未対応・対応済みの通知の件数 */
export function countNotifications(
  state: NotificationState,
  now: Date,
  filter: NotificationFilter,
  d1?: D1Database,
): Promise<number> {
  const db = getDb(d1);
  return db.$count(notifications, listCondition(db, state, now, filter));
}

/** 指定した通知のうち、ユーザーが参照できるもの。`ids` の順に返す */
export async function listNotificationsForUser(
  userId: string,
  ids: readonly string[],
  d1?: D1Database,
): Promise<Notification[]> {
  const db = getDb(d1);
  const found = new Map<string, Notification>();
  for (const chunk of chunkForBoundParameters(
    [...new Set(ids)],
    ACCESSIBLE_NOTIFICATIONS_CONDITION_PARAMETERS,
  )) {
    const rows = await db
      .select()
      .from(notifications)
      .where(
        and(
          inArray(notifications.id, chunk),
          accessibleNotificationsCondition(db, userId),
        ),
      );
    for (const row of rows) {
      found.set(row.id, row);
    }
  }
  return [...new Set(ids)].flatMap((id) => found.get(id) ?? []);
}

/**
 * 未読（`read_at` が NULL）の未対応通知の件数。ヘッダーのバッジ（`NotificationBadge`）が使う
 */
export async function countUnreadNotifications(
  now: Date,
  userId: string,
  d1?: D1Database,
): Promise<number> {
  const db = getDb(d1);
  const rows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(
      and(
        accessibleNotificationsCondition(db, userId),
        isNull(notifications.readAt),
        pendingCondition(now),
      ),
    );
  return rows.length;
}
