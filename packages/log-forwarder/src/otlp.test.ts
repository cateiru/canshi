import { describe, expect, it } from "vitest";
import {
  FAILURE_SUMMARY_MESSAGE,
  type OtlpKeyValue,
  readStructuredEvent,
  toOtlpLogsRequest,
  toUnixNano,
} from "./otlp";

const OBSERVED_AT = Date.UTC(2026, 11, 8, 3, 0, 5);
const AT = Date.UTC(2026, 11, 8, 3, 0, 0);

const AUDIT = { event: "admin.audit", action: "user.role.update" };

function traceItem(overrides: Partial<TraceItem> = {}): TraceItem {
  return {
    event: {
      request: {
        method: "POST",
        url: "https://admin.canshi.app/api/users/user-1/role?q=secret",
        headers: {
          "CF-Ray": "8f0123456789abcd-NRT",
          cookie: "CF_Authorization=token",
          "cf-access-jwt-assertion": "jwt",
        },
        getUnredacted() {
          return this;
        },
      },
      response: { status: 200 },
    },
    eventTimestamp: AT,
    logs: [],
    exceptions: [],
    diagnosticsChannelEvents: [],
    scriptName: "canshi-admin",
    scriptVersion: { id: "version-1" },
    outcome: "ok",
    executionModel: "stateless",
    truncated: false,
    cpuTime: 1,
    wallTime: 2,
    ...overrides,
  };
}

function log(level: string, message: unknown[], timestamp = AT): TraceLog {
  return { level, message, timestamp };
}

function withStatus(status: number): TraceItem["event"] {
  const event = traceItem().event as TraceItemFetchEventInfo;
  return { ...event, response: { status } };
}

function attributesOf(values: OtlpKeyValue[]) {
  return Object.fromEntries(values.map(({ key, value }) => [key, value]));
}

function recordsOf(items: TraceItem[]) {
  return (
    toOtlpLogsRequest(items, OBSERVED_AT)?.resourceLogs.flatMap(
      ({ scopeLogs }) => scopeLogs[0].logRecords,
    ) ?? []
  );
}

describe("toUnixNano", () => {
  it("ミリ秒をナノ秒の 10 進の文字列にする", () => {
    expect(toUnixNano(AT)).toBe(`${AT}000000`);
  });
});

describe("readStructuredEvent", () => {
  it("event を持つオブジェクトを 1 つだけ渡したものを構造化イベントとする", () => {
    expect(readStructuredEvent(log("info", [AUDIT]))).toEqual(AUDIT);
  });

  it("event を持つオブジェクトの JSON の文字列も構造化イベントとする", () => {
    expect(readStructuredEvent(log("info", [JSON.stringify(AUDIT)]))).toEqual(
      AUDIT,
    );
  });

  it("event のないもの・引数が複数のもの・ただの文字列は構造化イベントにしない", () => {
    expect(readStructuredEvent(log("info", [{ action: "x" }]))).toBeNull();
    expect(readStructuredEvent(log("info", [{ event: 1 }]))).toBeNull();
    expect(readStructuredEvent(log("info", [[AUDIT]]))).toBeNull();
    expect(
      readStructuredEvent(log("error", ["保存に失敗しました", AUDIT])),
    ).toBeNull();
    expect(readStructuredEvent(log("error", ["返信の本文"]))).toBeNull();
    expect(readStructuredEvent(log("info", ['"admin.audit"']))).toBeNull();
    expect(readStructuredEvent(log("info", []))).toBeNull();
  });
});

describe("toOtlpLogsRequest", () => {
  it("構造化イベントを、Worker ごとのサービスのログにする", () => {
    const request = toOtlpLogsRequest(
      [
        traceItem({
          logs: [
            log("debug", [{ event: "d" }], AT),
            log("log", [{ event: "l" }], AT + 1),
            log("info", [JSON.stringify({ event: "i", n: 1 })], AT + 2),
            log("warn", [{ event: "w" }], AT + 3),
            log("error", [{ event: "e" }], AT + 4),
            log("trace", [{ event: "t" }], AT + 5),
          ],
        }),
      ],
      OBSERVED_AT,
    );
    expect(request?.resourceLogs).toHaveLength(1);
    const [resourceLogs] = request?.resourceLogs ?? [];
    expect(attributesOf(resourceLogs.resource.attributes)).toEqual({
      "service.namespace": { stringValue: "canshi" },
      "service.name": { stringValue: "canshi-admin" },
      "service.version": { stringValue: "version-1" },
      "deployment.environment.name": { stringValue: "production" },
    });
    expect(resourceLogs.scopeLogs).toHaveLength(1);
    expect(resourceLogs.scopeLogs[0].scope).toEqual({
      name: "canshi-log-forwarder",
    });
    const records = resourceLogs.scopeLogs[0].logRecords;
    expect(
      records.map((record) => [
        record.severityNumber,
        record.severityText,
        record.body.stringValue,
        record.timeUnixNano,
      ]),
    ).toEqual([
      [5, "DEBUG", '{"event":"d"}', toUnixNano(AT)],
      [9, "INFO", '{"event":"l"}', toUnixNano(AT + 1)],
      [9, "INFO", '{"event":"i","n":1}', toUnixNano(AT + 2)],
      [13, "WARN", '{"event":"w"}', toUnixNano(AT + 3)],
      [17, "ERROR", '{"event":"e"}', toUnixNano(AT + 4)],
      [9, "INFO", '{"event":"t"}', toUnixNano(AT + 5)],
    ]);
    expect(records[0].observedTimeUnixNano).toBe(toUnixNano(OBSERVED_AT));
  });

  it("構造化イベントではない console の出力は送らない", () => {
    expect(
      toOtlpLogsRequest(
        [
          traceItem({
            logs: [
              log("log", ["件数", 3]),
              log("error", ["返信の本文を含むエラー", { event: "x" }]),
            ],
          }),
        ],
        OBSERVED_AT,
      ),
    ).toBeNull();
  });

  it("リクエストの方法・パス・応答のステータス・Ray ID を属性にし、クエリとヘッダーは送らない", () => {
    const request = toOtlpLogsRequest(
      [traceItem({ logs: [log("info", [AUDIT])] })],
      OBSERVED_AT,
    );
    const [record] = request?.resourceLogs[0].scopeLogs[0].logRecords ?? [];
    expect(attributesOf(record.attributes)).toEqual({
      "cloudflare.outcome": { stringValue: "ok" },
      "http.request.method": { stringValue: "POST" },
      "url.path": { stringValue: "/api/users/user-1/role" },
      "cloudflare.ray_id": { stringValue: "8f0123456789abcd-NRT" },
      "http.response.status_code": { intValue: "200" },
    });
    const json = JSON.stringify(request);
    expect(json).not.toContain("secret");
    expect(json).not.toContain("CF_Authorization");
    expect(json).not.toContain("jwt");
  });

  it.each([
    // 数字が 1 つしかないため、Cloudflare の伏せる条件に当てはまらないトークン
    [
      "/calendar/abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNO-7.ics",
      "/calendar/REDACTED",
    ],
    [
      "/invitations/abcdefghijklmnopqrstuvwxyz-ABCDEFGHIJ_KLMNO/inviter-icon",
      "/invitations/REDACTED/inviter-icon",
    ],
    // メールの配信停止の URL のトークン（JWT）
    [
      "/unsubscribe/eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEifQ.abcdefghijklmnopqrstuvwxyz/one-click",
      "/unsubscribe/REDACTED/one-click",
    ],
    ["/cats/0b5e6a52-5a0e-4c0f-9d0c-0d8f6f1f2a3b/edit", "/cats/REDACTED/edit"],
    [
      "/cats/REDACTED/notification-settings",
      "/cats/REDACTED/notification-settings",
    ],
    ["/api/v2/graphql", "/api/v2/graphql"],
    ["/", "/"],
  ])("パスの ID・トークンのような部分を伏せる（%s）", (path, expected) => {
    const [record] = recordsOf([
      traceItem({
        event: {
          request: {
            method: "GET",
            url: `https://canshi.app${path}`,
            headers: {},
            getUnredacted() {
              return this;
            },
          },
          response: { status: 500 },
        },
      }),
    ]);
    expect(attributesOf(record.attributes)).toMatchObject({
      "url.path": { stringValue: expected },
    });
  });

  it("定期実行は cron を属性にする", () => {
    const [record] = recordsOf([
      traceItem({
        event: { cron: "*/5 * * * *", scheduledTime: AT },
        logs: [log("info", [AUDIT])],
      }),
    ]);
    expect(attributesOf(record.attributes)).toEqual({
      "cloudflare.outcome": { stringValue: "ok" },
      "cloudflare.cron": { stringValue: "*/5 * * * *" },
    });
  });

  it("捕まえられなかった例外は、例外の名前だけの失敗の要約にし、メッセージとスタックは送らない", () => {
    const records = recordsOf([
      traceItem({
        event: withStatus(500),
        outcome: "exception",
        logs: [log("error", ["返信の本文"])],
        exceptions: [
          {
            timestamp: AT + 1,
            name: "TypeError",
            message: "返信の本文",
            stack: "TypeError: 返信の本文\n    at f",
          },
          { timestamp: AT + 2, name: "TypeError", message: "x" },
          { timestamp: AT + 3, name: "RangeError", message: "y" },
        ],
      }),
    ]);
    expect(records).toHaveLength(1);
    expect(records[0].severityText).toBe("ERROR");
    expect(records[0].body.stringValue).toBe(FAILURE_SUMMARY_MESSAGE);
    expect(records[0].timeUnixNano).toBe(toUnixNano(AT + 1));
    expect(attributesOf(records[0].attributes)).toMatchObject({
      "cloudflare.outcome": { stringValue: "exception" },
      "http.response.status_code": { intValue: "500" },
      "exception.type": { stringValue: "TypeError,RangeError" },
    });
    expect(JSON.stringify(records)).not.toContain("返信の本文");
  });

  it("例外のない異常な結果（CPU 時間の超過など）も失敗の要約にする", () => {
    const records = recordsOf([
      traceItem({ outcome: "exceededCpu", truncated: true }),
    ]);
    expect(records).toHaveLength(1);
    expect(records[0].body.stringValue).toBe(FAILURE_SUMMARY_MESSAGE);
    expect(records[0].timeUnixNano).toBe(toUnixNano(AT));
    expect(attributesOf(records[0].attributes)).toMatchObject({
      "cloudflare.outcome": { stringValue: "exceededCpu" },
      "cloudflare.truncated": { boolValue: true },
    });
  });

  it("Hono などが例外を捕まえて 5xx を返した実行も、構造化イベントに続けて失敗の要約にする", () => {
    const records = recordsOf([
      traceItem({
        event: withStatus(500),
        logs: [log("warn", [AUDIT], AT + 1)],
      }),
    ]);
    expect(records.map((record) => record.body.stringValue)).toEqual([
      JSON.stringify(AUDIT),
      FAILURE_SUMMARY_MESSAGE,
    ]);
    expect(attributesOf(records[1].attributes)).not.toHaveProperty(
      "exception.type",
    );
  });

  it("ログのない正常な実行・4xx の応答・接続が切れただけの実行は送らない", () => {
    expect(
      toOtlpLogsRequest(
        [
          traceItem(),
          traceItem({ event: withStatus(404) }),
          traceItem({ outcome: "canceled" }),
          traceItem({ outcome: "responseStreamDisconnected" }),
        ],
        OBSERVED_AT,
      ),
    ).toBeNull();
  });

  it("同じ Worker・版の実行はまとめ、Worker・版・プレビューごとにサービスを分ける", () => {
    const request = toOtlpLogsRequest(
      [
        traceItem({ logs: [log("info", [{ event: "a" }])] }),
        traceItem(),
        traceItem({ logs: [log("info", [{ event: "b" }])] }),
        traceItem({
          scriptVersion: { id: "version-2" },
          logs: [log("info", [{ event: "c" }])],
        }),
        traceItem({
          scriptName: "canshi",
          logs: [log("info", [{ event: "d" }])],
        }),
        traceItem({
          preview: { id: "p", slug: "branch", name: "branch" },
          logs: [log("info", [{ event: "e" }])],
        }),
      ],
      OBSERVED_AT,
    );
    expect(
      request?.resourceLogs.map(({ resource, scopeLogs }) => {
        const attributes = attributesOf(resource.attributes);
        return [
          attributes["service.name"],
          attributes["service.version"],
          attributes["deployment.environment.name"],
          scopeLogs[0].logRecords.map(
            (record) => JSON.parse(record.body.stringValue).event,
          ),
        ];
      }),
    ).toEqual([
      [
        { stringValue: "canshi-admin" },
        { stringValue: "version-1" },
        { stringValue: "production" },
        ["a", "b"],
      ],
      [
        { stringValue: "canshi-admin" },
        { stringValue: "version-2" },
        { stringValue: "production" },
        ["c"],
      ],
      [
        { stringValue: "canshi" },
        { stringValue: "version-1" },
        { stringValue: "production" },
        ["d"],
      ],
      [
        { stringValue: "canshi-admin" },
        { stringValue: "version-1" },
        { stringValue: "preview" },
        ["e"],
      ],
    ]);
  });
});
