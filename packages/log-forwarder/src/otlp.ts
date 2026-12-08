/**
 * Tail Worker が受け取った Worker の実行の記録（`TraceItem`）を、OpenTelemetry のログの送信の形
 * （OTLP/HTTP の JSON。`ExportLogsServiceRequest`）に変換する。
 *
 * JSON は OTLP の protobuf を JSON にしたもので、キーは lowerCamelCase、64 ビットの整数（時刻・
 * `intValue`）は 10 進の文字列にする（https://opentelemetry.io/docs/specs/otlp/#json-protobuf-encoding）
 */

export type OtlpAnyValue =
  | { stringValue: string }
  | { intValue: string }
  | { boolValue: boolean };

export type OtlpKeyValue = { key: string; value: OtlpAnyValue };

export type OtlpLogRecord = {
  timeUnixNano: string;
  observedTimeUnixNano: string;
  severityNumber: number;
  severityText: string;
  body: { stringValue: string };
  attributes: OtlpKeyValue[];
};

export type OtlpResourceLogs = {
  resource: { attributes: OtlpKeyValue[] };
  scopeLogs: { scope: { name: string }; logRecords: OtlpLogRecord[] }[];
};

export type OtlpLogsRequest = { resourceLogs: OtlpResourceLogs[] };

/**
 * Mackerel のログの画面では、`service.namespace` と `service.name` の組でサービスを選ぶ。
 * `service.name` は Worker 名（`canshi-admin` など）にする
 */
export const SERVICE_NAMESPACE = "canshi";

/** 送るログを作ったもの（OTLP の instrumentation scope） */
export const SCOPE_NAME = "canshi-log-forwarder";

/** OpenTelemetry のログの重要度（SeverityNumber）。それぞれの範囲の最初の値を使う */
const SEVERITY = {
  DEBUG: 5,
  INFO: 9,
  WARN: 13,
  ERROR: 17,
} as const;

type Severity = { number: number; text: string };

const UNSPECIFIED: Severity = { number: 0, text: "UNSPECIFIED" };
const ERROR: Severity = { number: SEVERITY.ERROR, text: "ERROR" };

/** console のメソッド（`TraceLog.level`）ごとの重要度 */
const CONSOLE_LEVEL_SEVERITY: Record<string, Severity> = {
  debug: { number: SEVERITY.DEBUG, text: "DEBUG" },
  info: { number: SEVERITY.INFO, text: "INFO" },
  log: { number: SEVERITY.INFO, text: "INFO" },
  warn: { number: SEVERITY.WARN, text: "WARN" },
  error: ERROR,
};

/**
 * 異常ではない実行の結果（`TraceItem.outcome`）。`canceled`・`responseStreamDisconnected` は、
 * 応答を返し終わる前にブラウザが接続を切ったときなどにも起きるため、異常として送らない
 */
const NORMAL_OUTCOMES = new Set([
  "ok",
  "canceled",
  "responseStreamDisconnected",
]);

function stringAttribute(key: string, value: string): OtlpKeyValue {
  return { key, value: { stringValue: value } };
}

function intAttribute(key: string, value: number): OtlpKeyValue {
  return { key, value: { intValue: String(Math.trunc(value)) } };
}

/** ミリ秒の UNIX 時刻を、OTLP のナノ秒の時刻（10 進の文字列）にする */
export function toUnixNano(milliseconds: number): string {
  return (BigInt(Math.trunc(milliseconds)) * 1_000_000n).toString();
}

/** console に渡された引数 1 つを文字列にする。Error は名前・メッセージ（あればスタック）にする */
function formatArgument(
  value: unknown,
  error: TraceLogErrorInfo | null | undefined,
): string {
  if (error) {
    return error.stack ?? `${error.name}: ${error.message}`;
  }
  if (typeof value === "string") {
    return value;
  }
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/**
 * console の呼び出し 1 回の引数を、ログの本文にする。console と同じく空白でつなぐ。
 * `console.info(JSON.stringify({...}))` のように JSON の文字列を 1 つ渡したときは、本文がそのまま JSON になり、
 * Mackerel の検索画面でキーと値で絞り込める
 */
export function formatLogMessage(log: TraceLog): string {
  const values: unknown[] = Array.isArray(log.message)
    ? log.message
    : [log.message];
  return values
    .map((value, index) => formatArgument(value, log.errorInfo?.[index]))
    .join(" ");
}

function findHeader(headers: Record<string, string>, name: string) {
  const entry = Object.entries(headers).find(
    ([key]) => key.toLowerCase() === name,
  );
  return entry?.[1];
}

/** URL のパスだけを返す。クエリ（検索語など）は送らない */
function urlPath(url: string): string | null {
  try {
    return new URL(url).pathname;
  } catch {
    return null;
  }
}

/** 1 回の実行のすべてのログに付ける属性（リクエストの方法・パス・応答のステータスなど） */
function invocationAttributes(item: TraceItem): OtlpKeyValue[] {
  const attributes = [stringAttribute("cloudflare.outcome", item.outcome)];
  if (item.entrypoint) {
    attributes.push(stringAttribute("cloudflare.entrypoint", item.entrypoint));
  }
  if (item.truncated) {
    attributes.push({
      key: "cloudflare.truncated",
      value: { boolValue: true },
    });
  }
  const event = item.event;
  if (event && "request" in event) {
    // ヘッダーそのもの（Cookie・Access の JWT など）は送らない
    const { request, response } = event;
    attributes.push(stringAttribute("http.request.method", request.method));
    const path = urlPath(request.url);
    if (path !== null) {
      attributes.push(stringAttribute("url.path", path));
    }
    const rayId = findHeader(request.headers, "cf-ray");
    if (rayId) {
      attributes.push(stringAttribute("cloudflare.ray_id", rayId));
    }
    if (response) {
      attributes.push(
        intAttribute("http.response.status_code", response.status),
      );
    }
  } else if (event && "cron" in event) {
    attributes.push(stringAttribute("cloudflare.cron", event.cron));
  }
  return attributes;
}

/** 実行した Worker ごとの属性。Mackerel のサービス（`service.namespace`・`service.name`）になる */
function resourceAttributes(item: TraceItem): OtlpKeyValue[] {
  const attributes = [
    stringAttribute("service.namespace", SERVICE_NAMESPACE),
    stringAttribute("service.name", item.scriptName ?? "unknown"),
    stringAttribute(
      "deployment.environment.name",
      item.preview ? "preview" : "production",
    ),
  ];
  if (item.scriptVersion?.id) {
    attributes.push(stringAttribute("service.version", item.scriptVersion.id));
  }
  if (item.preview) {
    attributes.push(
      stringAttribute("cloudflare.preview.name", item.preview.name),
    );
  }
  return attributes;
}

/**
 * 1 回の実行から送るログ。console の出力と、捕まえられなかった例外を送る。例外がないのに異常な結果で
 * 終わった実行（CPU 時間の超過など）は、その結果を 1 件のログにする。ログも例外もない正常な実行
 * （アクセスログ）は送らない
 */
function toLogRecords(item: TraceItem, observedAt: number): OtlpLogRecord[] {
  const attributes = invocationAttributes(item);
  const observedTimeUnixNano = toUnixNano(observedAt);
  const record = (
    timestamp: number,
    severity: Severity,
    body: string,
    extraAttributes: OtlpKeyValue[] = [],
  ): OtlpLogRecord => ({
    timeUnixNano: toUnixNano(timestamp),
    observedTimeUnixNano,
    severityNumber: severity.number,
    severityText: severity.text,
    body: { stringValue: body },
    attributes: [...attributes, ...extraAttributes],
  });

  const records = item.logs.map((log) =>
    record(
      log.timestamp,
      CONSOLE_LEVEL_SEVERITY[log.level] ?? UNSPECIFIED,
      formatLogMessage(log),
    ),
  );
  for (const exception of item.exceptions) {
    records.push(
      record(
        exception.timestamp,
        ERROR,
        `${exception.name}: ${exception.message}`,
        [
          stringAttribute("exception.type", exception.name),
          stringAttribute("exception.message", exception.message),
          ...(exception.stack
            ? [stringAttribute("exception.stacktrace", exception.stack)]
            : []),
        ],
      ),
    );
  }
  if (item.exceptions.length === 0 && !NORMAL_OUTCOMES.has(item.outcome)) {
    records.push(
      record(
        item.eventTimestamp ?? observedAt,
        ERROR,
        `Worker の実行が異常な結果（${item.outcome}）で終わりました`,
      ),
    );
  }
  return records;
}

/**
 * Tail Worker が受け取った実行の記録を、OTLP のログの送信の形にする。送るログがなければ null。
 * `observedAt` は Tail Worker が受け取った時刻（ミリ秒）
 */
export function toOtlpLogsRequest(
  items: readonly TraceItem[],
  observedAt: number,
): OtlpLogsRequest | null {
  const resources = new Map<string, OtlpResourceLogs>();
  for (const item of items) {
    const logRecords = toLogRecords(item, observedAt);
    if (logRecords.length === 0) {
      continue;
    }
    const attributes = resourceAttributes(item);
    const key = JSON.stringify(attributes);
    const resource = resources.get(key);
    if (resource) {
      resource.scopeLogs[0].logRecords.push(...logRecords);
    } else {
      resources.set(key, {
        resource: { attributes },
        scopeLogs: [{ scope: { name: SCOPE_NAME }, logRecords }],
      });
    }
  }
  return resources.size === 0
    ? null
    : { resourceLogs: [...resources.values()] };
}
