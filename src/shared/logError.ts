/*
 * サーバーのエラーのログ。Workers Logs と、Tail Worker（`packages/log-forwarder`）で送る Mackerel のログに残す。
 *
 * Tail Worker が Mackerel に送るのは、`event`（文字列）を持つオブジェクトを 1 つだけ console に渡したもの
 * （構造化イベント）だけ。例外のメッセージには、D1 のエラーの SQL のパラメーター（記録の内容など）のような
 * 利用者のデータが混ざりうるため、Mackerel に送るものと、Workers Logs だけに残す詳細を分けて出す。
 * 詳細は Workers Logs で、Mackerel のログの `cloudflare.ray_id`（定期実行・Workflow では時刻）から探す
 */

/** 捕まえたエラーのログの `event`。Mackerel で絞り込むときに使う */
export const APP_ERROR_EVENT = "app.error";

/** Mackerel に送らず、Workers Logs だけに残す値（記録・通知の ID、R2 のキーなど） */
export type LogDetail = Record<string, unknown>;

/** 例外の種類。メッセージと違って利用者のデータを含まないため、Mackerel に送ってよい */
export function errorNameOf(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

function write(
  level: "error" | "warn",
  message: string,
  error: unknown,
  detail: LogDetail | undefined,
): void {
  console[level]({
    event: APP_ERROR_EVENT,
    message,
    ...(error === undefined ? {} : { errorName: errorNameOf(error) }),
  });
  const details = [detail, error].filter((value) => value !== undefined);
  if (details.length > 0) {
    console[level](message, ...details);
  }
}

/**
 * サーバーで捕まえたエラーを残す。`message` は Mackerel にも送るため、決まった文言だけにし、ID・利用者の
 * 入力・外から受け取った値は埋め込まずに `detail` に入れる
 */
export function logError(
  message: string,
  error?: unknown,
  detail?: LogDetail,
): void {
  write("error", message, error, detail);
}

/** 処理は続けられるが気づきたいことを、警告として残す。`message`・`detail` は `logError` と同じ */
export function logWarning(message: string, detail?: LogDetail): void {
  write("warn", message, undefined, detail);
}
