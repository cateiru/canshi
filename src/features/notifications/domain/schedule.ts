/**
 * 通知のスケジュール実行の間隔（分）。`wrangler.toml` の `[triggers]` の
 * `crons`（15 分ごと）と合わせること
 */
export const SCHEDULE_INTERVAL_MINUTES = 15;

/**
 * `now` の次のスケジュール実行の時刻。Cron は UTC の 15 分区切りで動き、日本時間とのずれは
 * 9 時間ちょうどなので、Unix 時刻を 15 分で切り上げた時刻がそのまま実行時刻になる。
 * 区切りちょうどに予約した場合は、その回の実行に間に合わない可能性があるため次の回とする
 */
export function nextScheduledRunAt(now: Date): Date {
  const interval = SCHEDULE_INTERVAL_MINUTES * 60 * 1000;
  return new Date(Math.floor(now.getTime() / interval) * interval + interval);
}
