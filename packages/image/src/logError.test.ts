import { afterEach, describe, expect, it, vi } from "vitest";
import { logError, logWarning } from "./logError";

afterEach(() => vi.restoreAllMocks());

describe("logError", () => {
  it("Mackerel に送る構造化イベントには理由を入れず、Workers Logs だけに残す", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const cause = new Error("外から来た文字列");
    logError("失敗しました", { status: 502, code: "container_failed", cause });
    expect(error.mock.calls).toEqual([
      [
        {
          event: "image.error",
          message: "失敗しました",
          status: 502,
          code: "container_failed",
        },
      ],
      ["失敗しました", cause],
    ]);
  });

  it("理由がなければ、構造化イベントだけを残す", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    logWarning("混んでいます", { status: 503, code: "busy" });
    expect(warn.mock.calls).toEqual([
      [
        {
          event: "image.error",
          message: "混んでいます",
          status: 503,
          code: "busy",
        },
      ],
    ]);
  });
});
