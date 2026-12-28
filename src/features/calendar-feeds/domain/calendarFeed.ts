import {
  generateSessionToken,
  hashSessionToken,
} from "@/features/auth/domain/sessionToken";

/*
 * カレンダーの購読 URL（`calendar_feeds`）。URL に含めたトークンで、カレンダーアプリからの
 * 読み取りを認証する
 */

/** 購読 URL のパス。`/calendar/<トークン>.ics` */
export const CALENDAR_FEED_PATH_PREFIX = "/calendar/";

/** 購読 URL の拡張子。カレンダーアプリが iCalendar のファイルだと分かるよう付ける */
export const CALENDAR_FEED_EXTENSION = ".ics";

/** トークン（32 バイトの乱数を base64url にしたもの）を作る */
export function generateCalendarFeedToken(): string {
  return generateSessionToken();
}

/** DB に保存するトークンのハッシュ（SHA-256 の 16 進文字列）。トークンそのものは保存しない */
export function hashCalendarFeedToken(token: string): Promise<string> {
  return hashSessionToken(token);
}

/** トークンの形（base64url の 43 文字） */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/**
 * 購読 URL の最後の部分（`<トークン>.ics`）からトークンを取り出す。形が違えば null。
 * カレンダーアプリによっては拡張子を付けずに登録できるため、拡張子がなくても受け付ける
 */
export function readCalendarFeedToken(fileName: string): string | null {
  const token = fileName.endsWith(CALENDAR_FEED_EXTENSION)
    ? fileName.slice(0, -CALENDAR_FEED_EXTENSION.length)
    : fileName;
  return TOKEN_PATTERN.test(token) ? token : null;
}

/** 購読 URL（`https://canshi.app/calendar/<トークン>.ics`） */
export function calendarFeedUrl(origin: string, token: string): string {
  return `${origin}${CALENDAR_FEED_PATH_PREFIX}${token}${CALENDAR_FEED_EXTENSION}`;
}

/**
 * カレンダーアプリが読んだ日時を更新する間隔（秒）。読むたびに D1 へ書き込まないよう、
 * 前回の記録からこれより短い間の読み取りでは更新しない
 */
export const CALENDAR_FEED_ACCESS_INTERVAL_SECONDS = 60 * 60;
