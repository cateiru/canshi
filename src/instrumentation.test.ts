import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onRequestError } from "./instrumentation";

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

const request = {
  path: "/cats/cat-1?q=secret",
  method: "GET",
  headers: { cookie: "session=token" },
};

const context = {
  routerKind: "App Router",
  routePath: "/cats/[catId]",
  routeType: "render",
  revalidateReason: undefined,
} as const;

describe("onRequestError", () => {
  it("例外の名前・digest・ルートの形だけを構造化イベントにし、メッセージや実際のパスは出さない", () => {
    const error = Object.assign(new TypeError("備考の本文"), {
      digest: "1234567890",
    });
    onRequestError(error, request, context);
    expect(consoleError.mock.calls).toEqual([
      [
        {
          event: "app.request_error",
          errorName: "TypeError",
          routePath: "/cats/[catId]",
          routeType: "render",
          digest: "1234567890",
        },
      ],
    ]);
  });

  it("digest がなければ入れない", () => {
    onRequestError(new Error("x"), request, context);
    expect(consoleError.mock.calls[0][0]).not.toHaveProperty("digest");
  });
});
