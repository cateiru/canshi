/**
 * Tail Worker が受け取った Worker の実行の記録（`TraceItem`）から、Mackerel に送るものだけを選び、
 * OpenTelemetry のログの送信の形（OTLP/HTTP の JSON。`ExportLogsServiceRequest`）にする。
 *
 * console の出力を丸ごとは送らない。Hono が捕まえた例外の console.error や、D1 のエラー（SQL のパラメーターを
 * 含みうる）には、お問い合わせの本文などの利用者のデータが混ざりうるため。送るのは次の 2 つだけにする。
 *
 * - 構造化イベント：送る元の Worker が、`event`（文字列）を持つオブジェクトを 1 つだけ console に渡したもの
 *   （`console.info({ event: "admin.audit", ... })`。JSON の文字列でもよい）。送る元が `event` を付けて
 *   送るものを決める
 * - 失敗の要約：捕まえられなかった例外・異常な結果・5xx の応答で終わった実行を、決まった項目（例外の名前・
 *   結果・ステータス）だけで 1 件にしたもの。例外のメッセージ・スタックは送らない（Workers Logs で、
 *   `cloudflare.ray_id` などから詳細を探す）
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

/** 失敗の要約の本文 */
export const FAILURE_SUMMARY_MESSAGE = "Worker の実行が失敗しました";

type Severity = { number: number; text: string };

/** OpenTelemetry のログの重要度（SeverityNumber）。それぞれの範囲の最初の値を使う */
const DEBUG: Severity = { number: 5, text: "DEBUG" };
const INFO: Severity = { number: 9, text: "INFO" };
const WARN: Severity = { number: 13, text: "WARN" };
const ERROR: Severity = { number: 17, text: "ERROR" };

/** console のメソッド（`TraceLog.level`）ごとの重要度。ほかのメソッドは INFO にする */
const CONSOLE_LEVEL_SEVERITY: Record<string, Severity> = {
  debug: DEBUG,
  info: INFO,
  log: INFO,
  warn: WARN,
  error: ERROR,
};

/**
 * 異常ではない実行の結果（`TraceItem.outcome`）。`canceled`・`responseStreamDisconnected` は、
 * 応答を返し終わる前にブラウザが接続を切ったときなどにも起きるため、異常としない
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

function isEventObject(value: unknown): value is { event: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { event?: unknown }).event === "string"
  );
}

/**
 * console の呼び出し 1 回が構造化イベントなら、そのオブジェクトを返す。`event`（文字列）を持つ
 * オブジェクト（または、それを JSON にした文字列）を 1 つだけ渡したものだけを構造化イベントとする
 */
export function readStructuredEvent(log: TraceLog): { event: string } | null {
  const values: unknown[] = Array.isArray(log.message)
    ? log.message
    : [log.message];
  if (values.length !== 1) {
    return null;
  }
  const [value] = values;
  if (isEventObject(value)) {
    return value;
  }
  if (typeof value !== "string") {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(value);
    return isEventObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function findHeader(headers: Record<string, string>, name: string) {
  const entry = Object.entries(headers).find(
    ([key]) => key.toLowerCase() === name,
  );
  return entry?.[1];
}

/** パスの伏せた部分に入れる文字列。Cloudflare が Tail Worker に渡す URL で使うものに合わせる */
export const REDACTED = "REDACTED";

/**
 * ID・トークンのような、パスの区切り。長いパスの言葉（`notification-settings` など）は小文字とハイフンだけ
 * なので、16 文字以上で大文字か数字を含むものを ID・トークンとみなす
 */
function isIdentifierSegment(segment: string): boolean {
  return segment.length >= 16 && /[A-Z0-9]/.test(segment);
}

/**
 * URL のパスだけを、ID・トークンのような部分を伏せて返す。クエリ（検索語など）は送らない。
 *
 * カレンダーの購読 URL（`/calendar/<トークン>.ics`）・招待 URL（`/invitations/<トークン>`）のように、パスの
 * トークンだけで認証する URL がある。Tail Worker に届く URL は Cloudflare が ID のような部分を伏せているが、
 * base64 のトークンは大文字・小文字・数字をそれぞれ 2 つ以上含むものに限られるため、ここでも伏せる
 * （https://developers.cloudflare.com/workers/runtime-apis/handlers/tail/#tailrequest）
 */
function urlPath(url: string): string | null {
  try {
    return new URL(url).pathname
      .split("/")
      .map((segment) => (isIdentifierSegment(segment) ? REDACTED : segment))
      .join("/");
  } catch {
    return null;
  }
}

/** fetch の実行なら、そのリクエストと応答 */
function fetchEventOf(item: TraceItem) {
  const event = item.event;
  return event && "request" in event ? event : null;
}

/** 1 回の実行のすべてのログに付ける属性（リクエストの方法・パス・応答のステータスなど） */
function invocationAttributes(item: TraceItem): OtlpKeyValue[] {
  const attributes = [stringAttribute("cloudflare.outcome", item.outcome)];
  if (item.entrypoint) {
    attributes.push(stringAttribute("cloudflare.entrypoint", item.entrypoint));
  }
  if (item.truncated) {
    // ログが Tail Worker の受け取れる量を超えて切り詰められた（構造化イベントが欠けているかもしれない）
    attributes.push({
      key: "cloudflare.truncated",
      value: { boolValue: true },
    });
  }
  const fetchEvent = fetchEventOf(item);
  if (fetchEvent) {
    // ヘッダーそのもの（Cookie・Access の JWT など）は送らない
    const { request, response } = fetchEvent;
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
  } else if (item.event && "cron" in item.event) {
    attributes.push(stringAttribute("cloudflare.cron", item.event.cron));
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

/** 失敗した実行か。捕まえられなかった例外・異常な結果・5xx の応答のどれかがあれば失敗とする */
function isFailed(item: TraceItem): boolean {
  const status = fetchEventOf(item)?.response?.status;
  return (
    item.exceptions.length > 0 ||
    !NORMAL_OUTCOMES.has(item.outcome) ||
    (status !== undefined && status >= 500)
  );
}

/** 1 回の実行から送るログ（構造化イベントと、失敗した実行なら失敗の要約） */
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

  const records: OtlpLogRecord[] = [];
  for (const log of item.logs) {
    const event = readStructuredEvent(log);
    if (event) {
      records.push(
        record(
          log.timestamp,
          CONSOLE_LEVEL_SEVERITY[log.level] ?? INFO,
          JSON.stringify(event),
        ),
      );
    }
  }
  if (isFailed(item)) {
    const exceptionTypes = [...new Set(item.exceptions.map((e) => e.name))];
    records.push(
      record(
        item.exceptions[0]?.timestamp ?? item.eventTimestamp ?? observedAt,
        ERROR,
        FAILURE_SUMMARY_MESSAGE,
        exceptionTypes.length > 0
          ? [stringAttribute("exception.type", exceptionTypes.join(","))]
          : [],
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
