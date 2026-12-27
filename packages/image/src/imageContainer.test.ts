import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ImageError } from "./errors";

const process = vi.fn<(request: Request) => Promise<Response>>();

// Durable Object の土台は Workers の中にしかない
vi.mock("cloudflare:workers", () => ({ DurableObject: class {} }));
vi.mock("./containerRunner", () => ({
  ContainerRunner: class {
    process = process;
  },
}));

const { ImageContainer } = await import("./imageContainer");

const error = vi.spyOn(console, "error");
const warn = vi.spyOn(console, "warn");

beforeEach(() => {
  error.mockReset();
  warn.mockReset();
});
afterEach(() => process.mockReset());

function send(): Promise<Response> {
  const ctx = { container: { images: { processor: "registry/image" } } };
  const container = new ImageContainer(
    ctx as unknown as DurableObjectState,
    {} as Env,
  );
  return container.fetch(
    new Request("https://image/thumbnail", { method: "POST", body: "画像" }),
  );
}

describe("ImageContainer のログ", () => {
  it("コンテナで処理できなければ、種類と理由を残す", async () => {
    const cause = new Error("切れました");
    process.mockRejectedValue(
      new ImageError(502, "container_failed", { cause }),
    );
    expect((await send()).status).toBe(502);
    expect(error.mock.calls).toEqual([
      [
        {
          event: "image.error",
          message: "コンテナで画像を処理できませんでした",
          status: 502,
          code: "container_failed",
        },
      ],
      ["コンテナで画像を処理できませんでした", cause],
    ]);
  });

  it("混んでいて断ったときは、警告にする", async () => {
    process.mockRejectedValue(new ImageError(503, "busy"));
    expect((await send()).status).toBe(503);
    expect(error).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ event: "image.error", code: "busy" }),
    );
  });

  it("コンテナが 5xx を返したら残し、画像のせいの 4xx は残さない", async () => {
    process.mockResolvedValue(new Response(null, { status: 422 }));
    expect((await send()).status).toBe(422);
    expect(error).not.toHaveBeenCalled();

    process.mockResolvedValue(new Response(null, { status: 504 }));
    expect((await send()).status).toBe(504);
    expect(error).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ event: "image.error", status: 504 }),
    );
  });
});
