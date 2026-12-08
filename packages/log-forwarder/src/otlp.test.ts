import { describe, expect, it } from "vitest";
import {
  formatLogMessage,
  type OtlpKeyValue,
  toOtlpLogsRequest,
  toUnixNano,
} from "./otlp";

const OBSERVED_AT = Date.UTC(2026, 11, 8, 3, 0, 5);
const AT = Date.UTC(2026, 11, 8, 3, 0, 0);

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

function attributesOf(values: OtlpKeyValue[]) {
  return Object.fromEntries(values.map(({ key, value }) => [key, value]));
}

describe("toUnixNano", () => {
  it("ミリ秒をナノ秒の 10 進の文字列にする", () => {
    expect(toUnixNano(AT)).toBe(`${AT}000000`);
  });
});

describe("formatLogMessage", () => {
  it("文字列はそのまま、ほかの値は JSON にして空白でつなぐ", () => {
    expect(formatLogMessage(log("log", ["件数", 3, { ok: true }, null]))).toBe(
      '件数 3 {"ok":true} null',
    );
  });

  it("JSON の文字列を 1 つ渡したときは、本文がそのまま JSON になる", () => {
    const json = JSON.stringify({ event: "admin.audit", action: "x" });
    expect(formatLogMessage(log("info", [json]))).toBe(json);
  });

  it("Error はスタック（なければ名前とメッセージ）にする", () => {
    expect(
      formatLogMessage({
        ...log("error", ["保存に失敗しました", {}, {}]),
        errorInfo: [
          null,
          {
            name: "TypeError",
            message: "x is undefined",
            stack: "TypeError: x is undefined\n    at f",
          },
          { name: "Error", message: "boom" },
        ],
      }),
    ).toBe(
      "保存に失敗しました TypeError: x is undefined\n    at f Error: boom",
    );
  });

  it("JSON にできない値は String で文字列にする", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(formatLogMessage(log("log", [circular, undefined]))).toBe(
      "[object Object] undefined",
    );
  });
});

describe("toOtlpLogsRequest", () => {
  it("console の出力を、Worker ごとのサービスのログにする", () => {
    const request = toOtlpLogsRequest(
      [
        traceItem({
          logs: [
            log("debug", ["d"], AT),
            log("log", ["l"], AT + 1),
            log("info", ["i"], AT + 2),
            log("warn", ["w"], AT + 3),
            log("error", ["e"], AT + 4),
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
      [5, "DEBUG", "d", toUnixNano(AT)],
      [9, "INFO", "l", toUnixNano(AT + 1)],
      [9, "INFO", "i", toUnixNano(AT + 2)],
      [13, "WARN", "w", toUnixNano(AT + 3)],
      [17, "ERROR", "e", toUnixNano(AT + 4)],
    ]);
    expect(records[0].observedTimeUnixNano).toBe(toUnixNano(OBSERVED_AT));
  });

  it("リクエストの方法・パス・応答のステータス・Ray ID を属性にし、クエリとヘッダーは送らない", () => {
    const request = toOtlpLogsRequest(
      [traceItem({ logs: [log("info", ["x"])] })],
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

  it("定期実行は cron を属性にする", () => {
    const request = toOtlpLogsRequest(
      [
        traceItem({
          event: { cron: "*/5 * * * *", scheduledTime: AT },
          logs: [log("info", ["x"])],
        }),
      ],
      OBSERVED_AT,
    );
    const [record] = request?.resourceLogs[0].scopeLogs[0].logRecords ?? [];
    expect(attributesOf(record.attributes)).toEqual({
      "cloudflare.outcome": { stringValue: "ok" },
      "cloudflare.cron": { stringValue: "*/5 * * * *" },
    });
  });

  it("捕まえられなかった例外を ERROR のログにする", () => {
    const request = toOtlpLogsRequest(
      [
        traceItem({
          outcome: "exception",
          exceptions: [
            {
              timestamp: AT,
              name: "TypeError",
              message: "x is undefined",
              stack: "TypeError: x is undefined\n    at f",
            },
          ],
        }),
      ],
      OBSERVED_AT,
    );
    const records = request?.resourceLogs[0].scopeLogs[0].logRecords ?? [];
    expect(records).toHaveLength(1);
    expect(records[0].severityText).toBe("ERROR");
    expect(records[0].body.stringValue).toBe("TypeError: x is undefined");
    expect(attributesOf(records[0].attributes)).toMatchObject({
      "cloudflare.outcome": { stringValue: "exception" },
      "exception.type": { stringValue: "TypeError" },
      "exception.message": { stringValue: "x is undefined" },
      "exception.stacktrace": {
        stringValue: "TypeError: x is undefined\n    at f",
      },
    });
  });

  it("例外のない異常な結果（CPU 時間の超過など）は、その結果を ERROR のログにする", () => {
    const request = toOtlpLogsRequest(
      [traceItem({ outcome: "exceededCpu", truncated: true })],
      OBSERVED_AT,
    );
    const records = request?.resourceLogs[0].scopeLogs[0].logRecords ?? [];
    expect(records).toHaveLength(1);
    expect(records[0].severityText).toBe("ERROR");
    expect(records[0].body.stringValue).toContain("exceededCpu");
    expect(records[0].timeUnixNano).toBe(toUnixNano(AT));
    expect(attributesOf(records[0].attributes)).toMatchObject({
      "cloudflare.truncated": { boolValue: true },
    });
  });

  it("ログも例外もない正常な実行・接続が切れただけの実行は送らない", () => {
    expect(
      toOtlpLogsRequest(
        [
          traceItem(),
          traceItem({ outcome: "canceled" }),
          traceItem({ outcome: "responseStreamDisconnected" }),
        ],
        OBSERVED_AT,
      ),
    ).toBeNull();
  });

  it("同じ Worker・版の実行はまとめ、Worker・プレビューごとにサービスを分ける", () => {
    const request = toOtlpLogsRequest(
      [
        traceItem({ logs: [log("info", ["a"])] }),
        traceItem(),
        traceItem({ logs: [log("info", ["b"])] }),
        traceItem({ scriptName: "canshi", logs: [log("info", ["c"])] }),
        traceItem({
          preview: { id: "p", slug: "branch", name: "branch" },
          logs: [log("info", ["d"])],
        }),
      ],
      OBSERVED_AT,
    );
    expect(
      request?.resourceLogs.map(({ resource, scopeLogs }) => [
        attributesOf(resource.attributes)["service.name"],
        attributesOf(resource.attributes)["deployment.environment.name"],
        scopeLogs[0].logRecords.map((record) => record.body.stringValue),
      ]),
    ).toEqual([
      [
        { stringValue: "canshi-admin" },
        { stringValue: "production" },
        ["a", "b"],
      ],
      [{ stringValue: "canshi" }, { stringValue: "production" }, ["c"]],
      [{ stringValue: "canshi-admin" }, { stringValue: "preview" }, ["d"]],
    ]);
  });
});
