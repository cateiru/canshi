import { type OtlpLogsRequest, toOtlpLogsRequest } from "./otlp";

/**
 * Mackerel のログの受け口（OTLP/HTTP）。JSON（`http/json`）でも受け付ける
 * （https://mackerel.io/ja/docs/entry/log/sending）
 */
export const MACKEREL_OTLP_LOGS_ENDPOINT =
  "https://otlp.mackerelio.com:4318/v1/logs";

/** 1 回の送信を待つ時間 */
const REQUEST_TIMEOUT_MS = 5_000;

/** 送信を試す回数の上限（最初の 1 回を含む） */
export const MAX_ATTEMPTS = 3;

/** 送り直す前に待つ時間（1 回目の送り直し、2 回目の送り直し） */
const RETRY_DELAYS_MS = [500, 1_000];

/**
 * 送り直してよい応答のステータス。OTLP/HTTP の仕様で、サーバーが送り直しを求めるもの
 * （https://opentelemetry.io/docs/specs/otlp/#retryable-response-codes）
 */
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

/** 失敗したときに Tail Worker 自身のログに残す、Mackerel の応答の本文の長さの上限 */
const MAX_ERROR_BODY_LENGTH = 1000;

type Fetcher = typeof fetch;

export type SendOptions = {
  fetcher?: Fetcher;
  /** 送り直す前に待つ。テストで差し替える */
  sleep?: (milliseconds: number) => Promise<void>;
};

function defaultSleep(milliseconds: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}

/** OTLP の部分的な成功の応答から、受け付けられなかったログの件数とメッセージを読む */
function readPartialSuccess(text: string) {
  try {
    const partialSuccess = (
      JSON.parse(text) as {
        partialSuccess?: {
          rejectedLogRecords?: string | number;
          errorMessage?: string;
        };
      } | null
    )?.partialSuccess;
    const rejected = Number(partialSuccess?.rejectedLogRecords ?? 0);
    return rejected > 0
      ? { rejected, message: partialSuccess?.errorMessage ?? "" }
      : null;
  } catch {
    return null;
  }
}

/**
 * ログを Mackerel に送る。通信の失敗（時間切れを含む）と、送り直しを求める応答のときだけ、
 * `MAX_ATTEMPTS` 回まで送り直す。それでも送れなかったときや、送り直しても意味のない応答（キーの誤りなど）の
 * ときは、例外は投げずに Tail Worker 自身のログ（Workers Logs）に残す。一部のログだけを受け付けなかった
 * 応答（部分的な成功）は、全体を送り直すと受け付けたログが重なるため送り直さない。
 * Tail Worker の失敗は、ログを送った Worker の応答には影響しない
 */
export async function sendLogsToMackerel(
  request: OtlpLogsRequest,
  apiKey: string,
  { fetcher = fetch, sleep = defaultSleep }: SendOptions = {},
): Promise<void> {
  const body = JSON.stringify(request);
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const isLastAttempt = attempt === MAX_ATTEMPTS;
    let response: Response;
    try {
      response = await fetcher(MACKEREL_OTLP_LOGS_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Mackerel-Api-Key": apiKey,
        },
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (isLastAttempt) {
        console.error(
          `Mackerel にログを送れませんでした（${attempt} 回試しました）`,
          error,
        );
        return;
      }
      await sleep(RETRY_DELAYS_MS[attempt - 1]);
      continue;
    }
    const text = await response.text().catch(() => "");
    if (response.ok) {
      const partialSuccess = readPartialSuccess(text);
      if (partialSuccess) {
        console.warn(
          `Mackerel が ${partialSuccess.rejected} 件のログを受け付けませんでした`,
          partialSuccess.message.slice(0, MAX_ERROR_BODY_LENGTH),
        );
      }
      return;
    }
    if (!RETRYABLE_STATUSES.has(response.status) || isLastAttempt) {
      console.error(
        `Mackerel にログを送れませんでした（HTTP ${response.status}、${attempt} 回試しました）`,
        text.slice(0, MAX_ERROR_BODY_LENGTH),
      );
      return;
    }
    await sleep(RETRY_DELAYS_MS[attempt - 1]);
  }
}

/**
 * Tail Worker が受け取った実行の記録を、OTLP のログにして Mackerel に送る。送るログがなければ何もしない。
 * API キーが未設定なら送らずに、Tail Worker 自身のログに残す
 */
export async function forwardToMackerel(
  items: readonly TraceItem[],
  apiKey: string | undefined,
  options: { observedAt: number } & SendOptions,
): Promise<void> {
  const request = toOtlpLogsRequest(items, options.observedAt);
  if (!request) {
    return;
  }
  if (!apiKey) {
    console.error(
      "MACKEREL_API_KEY が設定されていないため、ログを Mackerel に送りませんでした",
    );
    return;
  }
  await sendLogsToMackerel(request, apiKey, options);
}
