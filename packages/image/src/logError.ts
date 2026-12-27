/*
 * エラーのログ。Workers Logs と、Tail Worker（`packages/log-forwarder`）で送る Mackerel のログに残す。
 *
 * Mackerel に送るのは、`event` を持つオブジェクトを 1 つだけ console に渡したもの（構造化イベント）だけ。例外の
 * メッセージは外から来た文字列を含みうるため、`cause` は別に出し、Workers Logs だけに残す
 */

/** Mackerel で絞り込むときに使う */
export const IMAGE_ERROR_EVENT = "image.error";

type ErrorLog = {
  /** 呼び出し側に返す応答のステータス */
  status?: number;
  /** 呼び出し側に返す、決まったエラーの種類（`errors.ts`） */
  code?: string;
  /** Mackerel に送らず、Workers Logs だけに残す */
  cause?: unknown;
};

/** `message` は Mackerel にも送るため、決まった文言だけにする */
export function logError(message: string, log: ErrorLog = {}): void {
  write("error", message, log);
}

/** 後でやり直せば済むが、気づきたいことを残す。`message` は `logError` と同じ */
export function logWarning(message: string, log: ErrorLog = {}): void {
  write("warn", message, log);
}

function write(
  level: "error" | "warn",
  message: string,
  { cause, ...fields }: ErrorLog,
): void {
  console[level]({ event: IMAGE_ERROR_EVENT, message, ...fields });
  if (cause !== undefined) {
    console[level](message, cause);
  }
}
