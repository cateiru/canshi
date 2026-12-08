import { type OtlpLogsRequest, toOtlpLogsRequest } from "./otlp";

/**
 * Mackerel のログの受け口（OTLP/HTTP）。JSON（`http/json`）でも受け付ける
 * （https://mackerel.io/ja/docs/entry/log/sending）
 */
export const MACKEREL_OTLP_LOGS_ENDPOINT =
  "https://otlp.mackerelio.com:4318/v1/logs";

/** 失敗したときに Tail Worker 自身のログに残す、Mackerel の応答の本文の長さの上限 */
const MAX_ERROR_BODY_LENGTH = 1000;

type Fetcher = typeof fetch;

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
 * ログを Mackerel に送る。失敗しても例外は投げず、Tail Worker 自身のログ（Workers Logs）に残す
 * （送り直しはしない。Tail Worker の失敗は、ログを送った Worker の応答には影響しない）
 */
export async function sendLogsToMackerel(
  request: OtlpLogsRequest,
  apiKey: string,
  fetcher: Fetcher = fetch,
): Promise<void> {
  let response: Response;
  try {
    response = await fetcher(MACKEREL_OTLP_LOGS_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Mackerel-Api-Key": apiKey,
      },
      body: JSON.stringify(request),
    });
  } catch (error) {
    console.error("Mackerel にログを送れませんでした", error);
    return;
  }
  const text = await response.text().catch(() => "");
  if (!response.ok) {
    console.error(
      `Mackerel にログを送れませんでした（HTTP ${response.status}）`,
      text.slice(0, MAX_ERROR_BODY_LENGTH),
    );
    return;
  }
  const partialSuccess = readPartialSuccess(text);
  if (partialSuccess) {
    console.warn(
      `Mackerel が ${partialSuccess.rejected} 件のログを受け付けませんでした`,
      partialSuccess.message.slice(0, MAX_ERROR_BODY_LENGTH),
    );
  }
}

/**
 * Tail Worker が受け取った実行の記録を、OTLP のログにして Mackerel に送る。送るログがなければ何もしない。
 * API キーが未設定なら送らずに、Tail Worker 自身のログに残す
 */
export async function forwardToMackerel(
  items: readonly TraceItem[],
  apiKey: string | undefined,
  options: { observedAt: number; fetcher?: Fetcher },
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
  await sendLogsToMackerel(request, apiKey, options.fetcher);
}
