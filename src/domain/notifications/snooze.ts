/** 通知を延期できる日数の上限 */
export const MAX_SNOOZE_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;

/** `now` から `days` 日後の、延期した通知を未対応に戻す日時。日数が正しくなければ null */
export function snoozeUntil(now: Date, days: number): Date | null {
  if (!Number.isInteger(days) || days < 1 || days > MAX_SNOOZE_DAYS) {
    return null;
  }
  return new Date(now.getTime() + days * DAY_MS);
}
