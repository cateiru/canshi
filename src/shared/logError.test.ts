import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logError, logWarning } from "./logError";

let consoleError: ReturnType<typeof vi.spyOn>;
let consoleWarn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("logError", () => {
  it("構造化イベントには文言と例外の名前だけを入れ、例外と詳細は別の出力に分ける", () => {
    const error = new TypeError("Failed query: ... params: 備考の本文");
    logError("記録の保存に失敗しました", error, { recordId: "record-1" });

    expect(consoleError.mock.calls).toEqual([
      [
        {
          event: "app.error",
          message: "記録の保存に失敗しました",
          errorName: "TypeError",
        },
      ],
      ["記録の保存に失敗しました", { recordId: "record-1" }, error],
    ]);
    const [event] = consoleError.mock.calls[0];
    expect(JSON.stringify(event)).not.toContain("備考の本文");
    expect(JSON.stringify(event)).not.toContain("record-1");
  });

  it("Error ではない値を投げられたときは、値の型だけを送る", () => {
    logError("保存に失敗しました", "備考の本文");
    expect(consoleError.mock.calls[0]).toEqual([
      {
        event: "app.error",
        message: "保存に失敗しました",
        errorName: "string",
      },
    ]);
  });

  it("例外も詳細もなければ、構造化イベントだけを出す", () => {
    logError("ログインに失敗しました");
    expect(consoleError.mock.calls).toEqual([
      [{ event: "app.error", message: "ログインに失敗しました" }],
    ]);
  });
});

describe("logWarning", () => {
  it("警告として、構造化イベントと詳細を出す", () => {
    logWarning("写真を飛ばしました", { objectKey: "cats/1.jpg" });
    expect(consoleError).not.toHaveBeenCalled();
    expect(consoleWarn.mock.calls).toEqual([
      [{ event: "app.error", message: "写真を飛ばしました" }],
      ["写真を飛ばしました", { objectKey: "cats/1.jpg" }],
    ]);
  });
});
