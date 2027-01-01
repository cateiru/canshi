import {
  and,
  desc,
  eq,
  exists,
  gte,
  inArray,
  isNull,
  lt,
  ne,
  notExists,
  sql,
} from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  cats,
  feedingRecords,
  feedingSchedules,
  notifications,
  pushDeliveries,
  shampooRecords,
  symptoms,
  weightRecords,
} from "@/db/schema";
import { NOTIFY_TIMEZONE } from "@/domain/notifications/defaults";
import type { NotificationMessage } from "@/domain/notifications/messages";
import type { NotificationGenerationRepository } from "@/domain/notifications/notificationGenerationRepository";
import type {
  FeedingNotRecordedCandidate,
  FeedingScheduleForRule,
  HouseholdNotificationCandidate,
  OpenSymptom,
  SymptomOngoingCandidate,
} from "@/domain/notifications/rules";
import {
  FEEDING_RECORD_LOOKBACK_MS,
  feedingRecordedUntil,
} from "@/domain/notifications/rules/feedingSchedule";
import { getNaiveLocalNow } from "@/domain/notifications/rules/localDate";

type Db = ReturnType<typeof getDb>;

/** 家 id ごとの、ごはんの時間（`evaluateFeedingSchedule` の入力） */
export async function listFeedingSchedulesByHousehold(
  db: Db,
): Promise<Map<string, FeedingScheduleForRule[]>> {
  const rows = await db
    .select({
      id: feedingSchedules.id,
      householdId: feedingSchedules.householdId,
      time: feedingSchedules.time,
      notifyAtTime: feedingSchedules.notifyAtTime,
      remindIfNotRecorded: feedingSchedules.remindIfNotRecorded,
    })
    .from(feedingSchedules);
  const byHousehold = new Map<string, FeedingScheduleForRule[]>();
  for (const { householdId, ...schedule } of rows) {
    const schedules = byHousehold.get(householdId) ?? [];
    schedules.push(schedule);
    byHousehold.set(householdId, schedules);
  }
  return byHousehold;
}

/**
 * 猫 id ごとの、直近のごはん記録の発生日時（naive UTC）。ごはんの時間の前後に記録があるかの
 * 判定に使う。ごはんの時間を登録した家の猫の記録だけを、全猫分まとめて 1 回のクエリで取得する。
 * `cats` との JOIN にすると、結合順によっては `feeding_records` 側が外側のループになり、
 * インデックス全体を走査してから期間で絞ることがある。猫 id を `cat_id IN (...)` で直接
 * 与え、`feeding_records_cat_id_occurred_at_idx` を猫ごとに期間で範囲検索させる
 */
export async function listRecentFeedingAtsByCat(
  db: Db,
  now: Date,
): Promise<Map<string, Date[]>> {
  const since = new Date(
    getNaiveLocalNow(now, NOTIFY_TIMEZONE).getTime() -
      FEEDING_RECORD_LOOKBACK_MS,
  );
  const rows = await db
    .select({
      catId: feedingRecords.catId,
      occurredAt: feedingRecords.occurredAt,
    })
    .from(feedingRecords)
    .where(
      and(
        inArray(
          feedingRecords.catId,
          db
            .select({ id: cats.id })
            .from(cats)
            .where(
              inArray(
                cats.householdId,
                db
                  .select({ householdId: feedingSchedules.householdId })
                  .from(feedingSchedules),
              ),
            ),
        ),
        gte(feedingRecords.occurredAt, since),
        isNull(feedingRecords.deletedAt),
      ),
    );
  const byCat = new Map<string, Date[]>();
  for (const { catId, occurredAt } of rows) {
    const feedingAts = byCat.get(catId) ?? [];
    feedingAts.push(occurredAt);
    byCat.set(catId, feedingAts);
  }
  return byCat;
}

/**
 * 家についての通知（ごはんの時間）を出してよいごはんの時間（`feeding_schedules` の行）に一致する条件。
 * 記録を読んでから通知を書くまでの間に、別のリクエストでごはんが記録されたり、ごはんの時間が
 * 削除・オフにされたりすることがある。そのまま書くと、もう不要な通知が残って Push まで
 * 送られてしまう。家の最後の猫が削除された・メモリーへ移された場合も、その片付け（
 * `dismissFeedingNotificationsOfCatlessHouseholds`）の後に書かれると通知が残ってしまう。
 * ごはんの時間がまだ有効で、家に記録できる猫がいて、範囲内に家の猫のごはん記録がないことの確認を、
 * 通知を書く文の条件に入れ、両者の間に更新が割り込まないようにする。
 * 記録は判定した時刻（スケジュール実行の予定時刻）ではなく、書く時点（`now`）までのものを
 * 数える。ステップが遅れたり再試行されたりして判定した時刻より後に記録された場合も、その記録の
 * 保存時にはまだ通知がなく完了にできないため、ここで書かないようにする
 */
function stillUnfedSchedule(
  db: Db,
  candidate: HouseholdNotificationCandidate,
  now: Date,
) {
  const recordedUntil = new Date(
    Math.min(
      candidate.recordWindow.end.getTime(),
      feedingRecordedUntil(getNaiveLocalNow(now, NOTIFY_TIMEZONE)).getTime(),
    ),
  );
  const enabledColumn =
    candidate.kind === "feeding_time"
      ? feedingSchedules.notifyAtTime
      : feedingSchedules.remindIfNotRecorded;
  return and(
    eq(feedingSchedules.id, candidate.referenceId),
    eq(feedingSchedules.householdId, candidate.householdId),
    eq(enabledColumn, true),
    // 記録できる猫（メモリーへ移していない猫）がいる家にだけ出す
    exists(
      db
        .select({ exists: sql`1` })
        .from(cats)
        .where(
          and(
            eq(cats.householdId, candidate.householdId),
            isNull(cats.memorialDate),
          ),
        ),
    ),
    notExists(
      db
        // 存在だけを見るので、インデックスにない列を選ばずに索引だけで判定させる
        .select({ exists: sql`1` })
        .from(feedingRecords)
        .where(
          and(
            // JOIN ではなく猫 id で絞り、インデックスを猫ごとに範囲検索させる
            // （`listRecentFeedingAtsByCat` と同じ理由）
            inArray(
              feedingRecords.catId,
              db
                .select({ id: cats.id })
                .from(cats)
                .where(eq(cats.householdId, candidate.householdId)),
            ),
            gte(feedingRecords.occurredAt, candidate.recordWindow.start),
            lt(feedingRecords.occurredAt, recordedUntil),
            isNull(feedingRecords.deletedAt),
          ),
        ),
    ),
  );
}

/**
 * 家についての通知（ごはんの時間）を、条件（`stillUnfedSchedule`）をもう一度確かめたうえで INSERT する。
 * INSERT ... SELECT では `$defaultFn` や SQL の既定値が効かないため、全カラムの値をテーブル定義の
 * 順に明示する（`insertSymptomOngoingNotification` と同じ方式）
 */
export async function insertHouseholdNotification(
  db: Db,
  candidate: HouseholdNotificationCandidate,
  message: NotificationMessage,
  now: Date = new Date(),
) {
  await db
    .insert(notifications)
    .select(
      db
        .select({
          id: sql`${crypto.randomUUID()}`.as("id"),
          catId: sql`null`.as("catId"),
          householdId: feedingSchedules.householdId,
          userId: sql`null`.as("userId"),
          kind: sql`${candidate.kind}`.as("kind"),
          referenceId: feedingSchedules.id,
          dedupeKey: sql`${candidate.dedupeKey}`.as("dedupeKey"),
          title: sql`${message.title}`.as("title"),
          body: sql`${message.body}`.as("body"),
          url: sql`${message.url}`.as("url"),
          dueAt: sql`${sql.param(candidate.dueAt, notifications.dueAt)}`.as(
            "dueAt",
          ),
          status: sql`'pending'`.as("status"),
          snoozedUntil: sql`null`.as("snoozedUntil"),
          readAt: sql`null`.as("readAt"),
          pushedAt: sql`null`.as("pushedAt"),
          createdAt: sql`(unixepoch())`.as("createdAt"),
          updatedAt: sql`(unixepoch())`.as("updatedAt"),
        })
        .from(feedingSchedules)
        .where(stillUnfedSchedule(db, candidate, now)),
    )
    .onConflictDoNothing({ target: notifications.dedupeKey });
}

/**
 * ごはんのリマインダーの 2 回目から。1 回目に作った通知が未対応のままなら、文言を今回のものに書き換え、
 * 未読・未送信に戻して Push を送り直させる。1 時間ごとに行を足すと、通知センターが同じごはんの通知で
 * 埋まり、どれかを完了にしても次が届いてしまうため、1 回のごはんにつき 1 行を使い続ける。
 *
 * - 完了・無視・延期にした通知は変えない。利用者が応えたら、その回のリマインダーは止まる
 * - 1 回目の行がなければ何もしない。過ぎた時間のごはんの時間を登録した直後に、急かす文言から始まらないようにする
 * - `due_at`（リマインダーの予定の時刻）が今回より前の行だけを変える。スケジュール実行が 1 時間に何度も
 *   動いたり、ステップが再試行されたりしても、送り直すのは 1 度だけになる
 * - Push の送信済みの記録（`push_deliveries`）は、延期（`snooze`）と同じく消さないと送り直されない。
 *   更新の後は条件が偽になるため、先に消す
 * - メールの送信済みの記録（`email_deliveries`）は残し、メールは 1 回のごはんにつき 1 通にする。1 日に送れる数
 *   （`MAX_EMAILS_PER_DAY`）をすべての利用者で分け合っているため
 */
export async function resendFeedingReminder(
  db: Db,
  candidate: FeedingNotRecordedCandidate,
  message: NotificationMessage,
  now: Date = new Date(),
) {
  const isOutdated = and(
    eq(notifications.dedupeKey, candidate.dedupeKey),
    eq(notifications.status, "pending"),
    lt(notifications.dueAt, candidate.dueAt),
    exists(
      db
        .select({ exists: sql`1` })
        .from(feedingSchedules)
        .where(stillUnfedSchedule(db, candidate, now)),
    ),
  );
  await db.batch([
    db
      .delete(pushDeliveries)
      .where(
        inArray(
          pushDeliveries.notificationId,
          db
            .select({ id: notifications.id })
            .from(notifications)
            .where(isOutdated),
        ),
      ),
    db
      .update(notifications)
      .set({
        title: message.title,
        body: message.body,
        dueAt: candidate.dueAt,
        readAt: null,
        pushedAt: null,
        updatedAt: new Date(),
      })
      .where(isOutdated),
  ]);
}

/**
 * 全猫の未解消（`ongoing`・`improving`）の症状記録を、その症状に対する `symptom_ongoing` 通知の
 * 対応状況とあわせて、猫 id ごとにまとめて返す（`evaluateSymptomOngoing` の入力）。
 * 猫ごとのループ内で問い合わせるとクエリ数が猫の数に比例して増えるため、全猫分を
 * 2 回のクエリでまとめて取得する
 */
export async function listOpenSymptomsByCat(
  db: Db,
): Promise<Map<string, OpenSymptom[]>> {
  const byCat = new Map<string, OpenSymptom[]>();
  const rows = await db
    .select({
      id: symptoms.id,
      catId: symptoms.catId,
      symptomType: symptoms.symptomType,
      onsetAt: symptoms.onsetAt,
      status: symptoms.status,
    })
    .from(symptoms)
    .where(and(ne(symptoms.status, "resolved"), isNull(symptoms.deletedAt)));
  if (rows.length === 0) {
    return byCat;
  }

  const symptomNotifications = await db
    .select({
      referenceId: notifications.referenceId,
      status: notifications.status,
      updatedAt: notifications.updatedAt,
    })
    .from(notifications)
    .where(eq(notifications.kind, "symptom_ongoing"));

  for (const row of rows) {
    // SQL で除外済みだが、型を `ongoing`・`improving` に絞り込むために判定する
    if (row.status === "resolved") {
      continue;
    }
    const related = symptomNotifications.filter(
      (notification) => notification.referenceId === row.id,
    );
    // 延期中（`snoozed`）の通知も、期日前かどうかに関わらず未対応として扱う
    const hasOpenNotification = related.some(
      (notification) =>
        notification.status === "pending" || notification.status === "snoozed",
    );
    const answeredTimes = related
      .filter(
        (notification) =>
          notification.status === "done" || notification.status === "dismissed",
      )
      .map((notification) => notification.updatedAt.getTime());
    const symptomsOfCat = byCat.get(row.catId) ?? [];
    symptomsOfCat.push({
      id: row.id,
      symptomType: row.symptomType,
      onsetAt: row.onsetAt,
      status: row.status,
      hasOpenNotification,
      lastAnsweredAt:
        answeredTimes.length > 0 ? new Date(Math.max(...answeredTimes)) : null,
    });
    byCat.set(row.catId, symptomsOfCat);
  }
  return byCat;
}

/**
 * 症状の確認通知を、対象の症状がまだ存在し未解消である場合に限って INSERT する。
 * `listOpenSymptomsByCat` で読んでからここで INSERT するまでの間に、別のリクエストで症状が
 * 解消・削除されたり、猫がメモリーへ移されたりすることがある。`notifications.reference_id` には外部キーがないため、そのまま
 * INSERT すると解消済み・存在しない症状への通知が残ってしまう。症状の再確認と INSERT を
 * 1 つの `INSERT ... SELECT` にすることで、両者の間に更新が割り込まないようにする。
 * INSERT ... SELECT では `$defaultFn` や SQL の既定値が効かないため、全カラムの値を
 * テーブル定義の順に明示する（`markCleaningNotificationDoneAction` と同じ方式）
 */
export async function insertSymptomOngoingNotification(
  db: Db,
  candidate: SymptomOngoingCandidate,
  message: NotificationMessage,
) {
  await db
    .insert(notifications)
    .select(
      db
        .select({
          id: sql`${crypto.randomUUID()}`.as("id"),
          catId: symptoms.catId,
          householdId: sql`null`.as("householdId"),
          userId: sql`null`.as("userId"),
          kind: sql`${candidate.kind}`.as("kind"),
          referenceId: symptoms.id,
          dedupeKey: sql`${candidate.dedupeKey}`.as("dedupeKey"),
          title: sql`${message.title}`.as("title"),
          body: sql`${message.body}`.as("body"),
          url: sql`${message.url}`.as("url"),
          dueAt: sql`${sql.param(candidate.dueAt, notifications.dueAt)}`.as(
            "dueAt",
          ),
          status: sql`'pending'`.as("status"),
          snoozedUntil: sql`null`.as("snoozedUntil"),
          readAt: sql`null`.as("readAt"),
          pushedAt: sql`null`.as("pushedAt"),
          createdAt: sql`(unixepoch())`.as("createdAt"),
          updatedAt: sql`(unixepoch())`.as("updatedAt"),
        })
        .from(symptoms)
        .where(
          and(
            eq(symptoms.id, candidate.symptomId),
            eq(symptoms.catId, candidate.catId),
            ne(symptoms.status, "resolved"),
            isNull(symptoms.deletedAt),
            // 判定後に猫がメモリーへ移されていれば作らない（`insertCatNotification` と同じ理由）
            exists(
              db
                .select({ exists: sql`1` })
                .from(cats)
                .where(
                  and(eq(cats.id, symptoms.catId), isNull(cats.memorialDate)),
                ),
            ),
          ),
        ),
    )
    .onConflictDoNothing({ target: notifications.dedupeKey });
}

/**
 * D1 を読み書きする `NotificationGenerationRepository`
 */
export function createNotificationGenerationRepository(
  d1: D1Database,
): NotificationGenerationRepository {
  const db = getDb(d1);
  return {
    listOpenSymptomsByCat: () => listOpenSymptomsByCat(db),

    async findLatestShampooAt(catId) {
      const [latest] = await db
        .select({ performedAt: shampooRecords.performedAt })
        .from(shampooRecords)
        .where(
          and(
            eq(shampooRecords.catId, catId),
            isNull(shampooRecords.deletedAt),
          ),
        )
        .orderBy(desc(shampooRecords.performedAt))
        .limit(1);
      return latest?.performedAt ?? null;
    },

    async findLatestWeightAt(catId) {
      const [latest] = await db
        .select({ occurredAt: weightRecords.occurredAt })
        .from(weightRecords)
        .where(
          and(eq(weightRecords.catId, catId), isNull(weightRecords.deletedAt)),
        )
        .orderBy(desc(weightRecords.occurredAt))
        .limit(1);
      return latest?.occurredAt ?? null;
    },

    listFeedingSchedulesByHousehold: () => listFeedingSchedulesByHousehold(db),

    listRecentFeedingAtsByCat: (now) => listRecentFeedingAtsByCat(db, now),

    async insertCatNotification(candidate, message) {
      // 猫の一覧を読んでから INSERT するまでの間に、猫がメモリーへ移されることがある。
      // メモリーへ移す処理が未対応の通知を閉じた後に作ると Push まで届いてしまうため、
      // 猫がメモリーへ移していないことの確認と INSERT を 1 つの `INSERT ... SELECT` にする。
      // `$defaultFn` や SQL の既定値が効かないため、全カラムの値をテーブル定義の順に明示する
      await db
        .insert(notifications)
        .select(
          db
            .select({
              id: sql`${crypto.randomUUID()}`.as("id"),
              catId: cats.id,
              householdId: sql`null`.as("householdId"),
              userId: sql`null`.as("userId"),
              kind: sql`${candidate.kind}`.as("kind"),
              referenceId: sql`${candidate.referenceId}`.as("referenceId"),
              dedupeKey: sql`${candidate.dedupeKey}`.as("dedupeKey"),
              title: sql`${message.title}`.as("title"),
              body: sql`${message.body}`.as("body"),
              url: sql`${message.url}`.as("url"),
              dueAt: sql`${sql.param(candidate.dueAt, notifications.dueAt)}`.as(
                "dueAt",
              ),
              status: sql`'pending'`.as("status"),
              snoozedUntil: sql`null`.as("snoozedUntil"),
              readAt: sql`null`.as("readAt"),
              pushedAt: sql`null`.as("pushedAt"),
              createdAt: sql`(unixepoch())`.as("createdAt"),
              updatedAt: sql`(unixepoch())`.as("updatedAt"),
            })
            .from(cats)
            .where(
              and(eq(cats.id, candidate.catId), isNull(cats.memorialDate)),
            ),
        )
        .onConflictDoNothing({ target: notifications.dedupeKey });
    },

    insertSymptomOngoingNotification: (candidate, message) =>
      insertSymptomOngoingNotification(db, candidate, message),

    insertHouseholdNotification: (candidate, message) =>
      insertHouseholdNotification(db, candidate, message),

    resendFeedingReminder: (candidate, message) =>
      resendFeedingReminder(db, candidate, message),
  };
}
