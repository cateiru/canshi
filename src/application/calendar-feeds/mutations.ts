import {
  CALENDAR_FEED_ACCESS_INTERVAL_SECONDS,
  generateCalendarFeedToken,
  hashCalendarFeedToken,
} from "@/domain/calendar-feeds/calendarFeed";
import { createCalendarFeedRepository } from "@/infrastructure/calendar-feeds/calendarFeedRepository";

/*
 * カレンダーの購読 URL の発行・作り直し・停止と、読んだ日時の記録（ユースケース）
 */

/**
 * 購読 URL のトークンを発行し、トークンを返す。すでに発行していれば作り直し、前の URL は使えなくなる。
 * DB にはハッシュだけを保存するため、トークンを返せるのはこのときだけ
 */
export async function issueCalendarFeed(
  userId: string,
  d1: D1Database,
): Promise<{ token: string }> {
  const token = generateCalendarFeedToken();
  await createCalendarFeedRepository(d1).upsert(
    userId,
    await hashCalendarFeedToken(token),
    new Date(),
  );
  return { token };
}

/** 購読 URL を削除する。次の読み取りから使えなくなる。発行していなければ false */
export async function deleteCalendarFeed(
  userId: string,
  d1: D1Database,
): Promise<boolean> {
  return createCalendarFeedRepository(d1).remove(userId);
}

/** カレンダーアプリが読んだ日時を記録する。前回の記録から 1 時間以内なら更新しない */
export async function recordCalendarFeedAccess(
  tokenHash: string,
  now: Date,
  d1: D1Database,
): Promise<void> {
  await createCalendarFeedRepository(d1).recordAccess(
    tokenHash,
    now,
    CALENDAR_FEED_ACCESS_INTERVAL_SECONDS,
  );
}
